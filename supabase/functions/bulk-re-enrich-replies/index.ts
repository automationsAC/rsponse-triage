import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.58.0';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

Deno.serve(async (req) => {
  // Handle CORS preflight requests
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const supabase = createClient(supabaseUrl, supabaseKey);

    // Authenticate user
    const authHeader = req.headers.get('Authorization');
    if (!authHeader) {
      return new Response(JSON.stringify({ error: 'Missing authorization' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const { data: { user }, error: authError } = await supabase.auth.getUser(
      authHeader.replace('Bearer ', '')
    );

    if (authError || !user) {
      return new Response(JSON.stringify({ error: 'Invalid authorization' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // Get user's organization
    const { data: profile } = await supabase
      .from('profiles')
      .select('organization_id')
      .eq('id', user.id)
      .single();

    if (!profile?.organization_id) {
      return new Response(JSON.stringify({ error: 'User not in organization' }), {
        status: 403,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const { filter = 'all', batchSize = 10 } = await req.json().catch(() => ({}));

    // Build query based on filter
    let query = supabase
      .from('replies')
      .select('id, lead_email, status, instantly_data')
      .eq('organization_id', profile.organization_id);

    // We'll filter after fetching since JSONB queries can be complex
    const { data: allReplies, error: fetchError } = await query;

    if (fetchError) {
      console.error('Error fetching replies:', fetchError);
      return new Response(JSON.stringify({ error: 'Failed to fetch replies' }), {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // Apply client-side filtering based on enrichment status
    let replies = allReplies || [];
    if (filter === 'unenriched') {
      // Filter for replies without enriched data in instantly_data.enriched
      replies = replies.filter(r => !r.instantly_data?.enriched);
    } else if (filter === 'failed') {
      replies = replies.filter(r => ['new', 'pending'].includes(r.status));
    }
    // 'all' filter keeps all replies

    if (!replies || replies.length === 0) {
      return new Response(JSON.stringify({ 
        message: 'No replies to re-enrich',
        total: 0,
        processed: 0 
      }), {
        status: 200,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    console.log(`Starting bulk re-enrichment for ${replies.length} replies`);

    // Background task to process enrichment
    const enrichmentTask = async () => {
      let processed = 0;
      let succeeded = 0;
      let failed = 0;

      // Process in batches to avoid overwhelming the system
      for (let i = 0; i < replies.length; i += batchSize) {
        const batch = replies.slice(i, i + batchSize);
        
        console.log(`Processing batch ${Math.floor(i / batchSize) + 1}/${Math.ceil(replies.length / batchSize)}`);

        // Process batch in parallel
        const batchResults = await Promise.allSettled(
          batch.map(async (reply) => {
            try {
              // Call the enrich-reply-data function for each reply
              const { error: enrichError } = await supabase.functions.invoke('enrich-reply-data', {
                body: { replyId: reply.id },
              });

              if (enrichError) {
                console.error(`Failed to enrich reply ${reply.id}:`, enrichError);
                throw enrichError;
              }

              console.log(`✅ Successfully enriched reply ${reply.id} (${reply.lead_email})`);
              return { success: true, replyId: reply.id };
            } catch (error) {
              console.error(`❌ Error enriching reply ${reply.id}:`, error);
              return { success: false, replyId: reply.id, error };
            }
          })
        );

        // Count results
        batchResults.forEach((result) => {
          processed++;
          if (result.status === 'fulfilled' && result.value.success) {
            succeeded++;
          } else {
            failed++;
          }
        });

        // Small delay between batches to avoid rate limiting
        if (i + batchSize < replies.length) {
          await new Promise(resolve => setTimeout(resolve, 1000));
        }
      }

      console.log(`Bulk re-enrichment complete: ${processed} total, ${succeeded} succeeded, ${failed} failed`);
      
      // Log the completion in action_logs
      await supabase.from('action_logs').insert({
        action_type: 'bulk_re_enrich_completed',
        organization_id: profile.organization_id,
        performed_by: user.id,
        additional_data: {
          total: replies.length,
          processed,
          succeeded,
          failed,
          filter,
        },
      });
    };

    // Start background task using globalThis
    (globalThis as any).EdgeRuntime?.waitUntil?.(enrichmentTask()) || enrichmentTask();

    // Return immediate response
    return new Response(JSON.stringify({
      message: 'Bulk re-enrichment started',
      total: replies.length,
      status: 'processing',
      filter,
    }), {
      status: 200,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });

  } catch (error) {
    console.error('Unexpected error:', error);
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    return new Response(JSON.stringify({ error: errorMessage }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
