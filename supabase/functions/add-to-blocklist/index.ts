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
    const supabase = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_ANON_KEY') ?? '',
      {
        global: {
          headers: { Authorization: req.headers.get('Authorization')! },
        },
      }
    );

    // Verify user is authenticated
    const {
      data: { user },
      error: userError,
    } = await supabase.auth.getUser();

    if (userError || !user) {
      console.error('Authentication error:', userError);
      return new Response(
        JSON.stringify({ error: 'Unauthorized' }),
        { 
          status: 401, 
          headers: { ...corsHeaders, 'Content-Type': 'application/json' } 
        }
      );
    }

    const { email, type, replyId } = await req.json();

    if (!email) {
      return new Response(
        JSON.stringify({ error: 'Email is required' }),
        { 
          status: 400, 
          headers: { ...corsHeaders, 'Content-Type': 'application/json' } 
        }
      );
    }

    console.log(`Adding to blocklist: ${email} (type: ${type || 'email'}), replyId: ${replyId}`);

    const instantlyApiKey = Deno.env.get('INSTANTLY_API_KEY');
    if (!instantlyApiKey) {
      console.error('INSTANTLY_API_KEY not configured');
      return new Response(
        JSON.stringify({ error: 'API key not configured' }),
        { 
          status: 500, 
          headers: { ...corsHeaders, 'Content-Type': 'application/json' } 
        }
      );
    }

    // Determine the value to block (domain or email)
    let blValue = email;
    if (type === 'domain') {
      // Extract domain from email
      const domain = email.split('@')[1];
      if (!domain) {
        return new Response(
          JSON.stringify({ error: 'Invalid email format' }),
          { 
            status: 400, 
            headers: { ...corsHeaders, 'Content-Type': 'application/json' } 
          }
        );
      }
      blValue = domain;
    }

    // Call Instantly API to add to blocklist
    const instantlyResponse = await fetch('https://api.instantly.ai/api/v2/block-lists-entries', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${instantlyApiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        bl_value: blValue
      })
    });

    if (!instantlyResponse.ok) {
      const errorText = await instantlyResponse.text();
      console.error('Instantly API error:', instantlyResponse.status, errorText);
      return new Response(
        JSON.stringify({ 
          error: 'Failed to add to blocklist',
          details: errorText 
        }),
        { 
          status: instantlyResponse.status, 
          headers: { ...corsHeaders, 'Content-Type': 'application/json' } 
        }
      );
    }

    const result = await instantlyResponse.json();
    console.log('Successfully added to blocklist:', result);

    // Update reply status to "done" (not interested) if replyId is provided
    if (replyId) {
      console.log(`Updating reply ${replyId} status to "done"`);
      
      const { error: updateError } = await supabase
        .from('replies')
        .update({ status: 'done' })
        .eq('id', replyId);

      if (updateError) {
        console.error('Error updating reply status:', updateError);
        // Don't fail the whole operation if status update fails
      } else {
        console.log(`Successfully updated reply ${replyId} status to "done"`);
        
        // Log the action
        const { data: profile } = await supabase
          .from('profiles')
          .select('organization_id')
          .eq('id', user.id)
          .single();

        if (profile) {
          await supabase.from('action_logs').insert({
            reply_id: replyId,
            action_type: 'blocked',
            performed_by: user.id,
            organization_id: profile.organization_id,
            additional_data: {
              block_type: type,
              blocked_value: blValue
            }
          });
        }
      }
    }

    return new Response(
      JSON.stringify({ 
        success: true,
        data: result,
        message: `Successfully blocked ${type === 'domain' ? 'domain' : 'email'}: ${blValue}${replyId ? ' and marked as not interested' : ''}`
      }),
      { 
        status: 200, 
        headers: { ...corsHeaders, 'Content-Type': 'application/json' } 
      }
    );

  } catch (error: any) {
    console.error('Error in add-to-blocklist function:', error);
    return new Response(
      JSON.stringify({ 
        error: 'Internal server error',
        details: error.message 
      }),
      { 
        status: 500, 
        headers: { ...corsHeaders, 'Content-Type': 'application/json' } 
      }
    );
  }
});
