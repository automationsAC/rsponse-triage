import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.38.0";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

// Background processing function
async function processJobsInBackground(supabaseClient: any, jobs: any[], instantlyApiKey: string) {
  console.log(`Background: Processing ${jobs.length} sync jobs`);

  for (const job of jobs) {
    console.log(`\n=== Processing job ${job.id} for organization ${job.organization_id} ===`);

    // Mark job as processing
    await supabaseClient
      .from('sync_jobs')
      .update({ 
        status: 'processing',
        started_at: new Date().toISOString()
      })
      .eq('id', job.id);

    try {
      // Get tracked campaigns for this organization
      const { data: campaigns, error: campaignsError } = await supabaseClient
        .from('campaigns')
        .select('instantly_campaign_id, campaign_name')
        .eq('organization_id', job.organization_id)
        .eq('is_tracked', true);

      if (campaignsError) {
        throw new Error('Error fetching campaigns: ' + campaignsError.message);
      }

      if (!campaigns || campaigns.length === 0) {
        console.log('No tracked campaigns found');
        await supabaseClient
          .from('sync_jobs')
          .update({ 
            status: 'completed',
            completed_at: new Date().toISOString(),
            progress: { processed: 0, total: 0, campaigns: [] }
          })
          .eq('id', job.id);
        continue;
      }

      const progress = {
        processed: 0,
        total: 0,
        campaigns: [] as any[]
      };

      // Process each campaign
      for (const campaign of campaigns) {
        console.log(`Syncing leads for campaign: ${campaign.campaign_name}`);
        
        const campaignProgress = {
          campaign_id: campaign.instantly_campaign_id,
          campaign_name: campaign.campaign_name,
          leads_synced: 0
        };

        try {
          let hasMore = true;
          let startingAfter: string | undefined = undefined;
          const BATCH_SIZE = 100;

          while (hasMore) {
            const requestBody: any = {
              campaign: campaign.instantly_campaign_id,
              limit: BATCH_SIZE,
            };

            if (startingAfter) {
              requestBody.starting_after = startingAfter;
            }

            const leadsResponse = await fetch(
              'https://api.instantly.ai/api/v2/leads/list',
              {
                method: 'POST',
                headers: {
                  'Authorization': `Bearer ${instantlyApiKey}`,
                  'Content-Type': 'application/json',
                },
                body: JSON.stringify(requestBody),
              }
            );

            if (!leadsResponse.ok) {
              console.error(`Error fetching leads: ${leadsResponse.status}`);
              break;
            }

            const leadsData = await leadsResponse.json();
            const leads = leadsData?.items || [];
            const nextCursor = leadsData?.next_starting_after;

            console.log(`Fetched ${leads.length} leads`);

            // Prepare batch of leads for upsert
            const leadsToUpsert = leads.map((lead: any) => {
              const propertyName = 
                lead.payload?.property_name || 
                lead.payload?.propertyName ||
                lead.payload?.property ||
                lead.payload?.Property_Name ||
                lead.payload?.['Property Name'] ||
                lead.company_name ||
                null;

              return {
                organization_id: job.organization_id,
                campaign_id: campaign.instantly_campaign_id,
                lead_email: lead.email,
                property_name: propertyName,
                lead_data: {
                  first_name: lead.first_name || null,
                  last_name: lead.last_name || null,
                  company_name: lead.company_name || null,
                  payload: lead.payload || {},
                  status: lead.status || null,
                },
                updated_at: new Date().toISOString(),
              };
            });

            // Batch upsert
            if (leadsToUpsert.length > 0) {
              const { error: upsertError } = await supabaseClient
                .from('campaign_leads')
                .upsert(leadsToUpsert, {
                  onConflict: 'organization_id,lead_email',
                });

              if (upsertError) {
                console.error('Error batch upserting leads:', upsertError);
              } else {
                campaignProgress.leads_synced += leadsToUpsert.length;
                progress.processed += leadsToUpsert.length;
                progress.total += leadsToUpsert.length;

                // Update job progress every batch
                await supabaseClient
                  .from('sync_jobs')
                  .update({ progress })
                  .eq('id', job.id);
              }
            }

            // Check if there are more pages
            if (nextCursor && leads.length === BATCH_SIZE) {
              startingAfter = nextCursor;
            } else {
              hasMore = false;
            }
          }

          progress.campaigns.push(campaignProgress);
          console.log(`Campaign ${campaign.campaign_name}: synced ${campaignProgress.leads_synced} leads`);

        } catch (campaignError) {
          console.error(`Error processing campaign ${campaign.campaign_name}:`, campaignError);
          progress.campaigns.push({
            ...campaignProgress,
            error: campaignError instanceof Error ? campaignError.message : 'Unknown error'
          });
        }
      }

      // Mark job as completed
      await supabaseClient
        .from('sync_jobs')
        .update({ 
          status: 'completed',
          completed_at: new Date().toISOString(),
          progress
        })
        .eq('id', job.id);

      console.log(`Job ${job.id} completed: ${progress.processed} leads synced across ${progress.campaigns.length} campaigns`);

    } catch (error) {
      console.error(`Job ${job.id} failed:`, error);
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      
      await supabaseClient
        .from('sync_jobs')
        .update({ 
          status: 'failed',
          error_message: errorMessage,
          completed_at: new Date().toISOString()
        })
        .eq('id', job.id);
    }
  }

  console.log('Background processing completed');
}

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  const supabaseClient = createClient(
    Deno.env.get('SUPABASE_URL') ?? '',
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
  );

  const instantlyApiKey = Deno.env.get('INSTANTLY_API_KEY');
  
  if (!instantlyApiKey) {
    return new Response(
      JSON.stringify({ error: 'Instantly.ai API key not configured' }),
      { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }

  try {
    // Get pending jobs (limit to 1 at a time for background processing)
    const { data: jobs, error: jobsError } = await supabaseClient
      .from('sync_jobs')
      .select('*')
      .eq('status', 'pending')
      .order('created_at', { ascending: true })
      .limit(1);

    if (jobsError) {
      throw new Error('Error fetching jobs: ' + jobsError.message);
    }

    if (!jobs || jobs.length === 0) {
      return new Response(
        JSON.stringify({ message: 'No pending jobs to process' }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    console.log(`Starting background processing for ${jobs.length} job(s)`);

    // Start background processing without waiting
    // @ts-ignore - EdgeRuntime is available in Deno Deploy
    EdgeRuntime.waitUntil(processJobsInBackground(supabaseClient, jobs, instantlyApiKey));

    // Return immediately
    return new Response(
      JSON.stringify({ 
        success: true,
        message: `Started processing ${jobs.length} job(s) in background`,
        job_ids: jobs.map(j => j.id)
      }),
      {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 200,
      }
    );
  } catch (error) {
    console.error('Error in process-sync-jobs:', error);
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    return new Response(
      JSON.stringify({ error: errorMessage }),
      {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 500,
      }
    );
  }
});
