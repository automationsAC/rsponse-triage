import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.38.0";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const supabaseClient = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
    );

    // Get authorization header
    const authHeader = req.headers.get('Authorization');
    if (!authHeader) {
      throw new Error('No authorization header');
    }

    // Get the user from the JWT
    const { data: { user }, error: userError } = await supabaseClient.auth.getUser(
      authHeader.replace('Bearer ', '')
    );

    if (userError || !user) {
      throw new Error('Unauthorized');
    }

    console.log('Fetching campaigns for user:', user.id);

    // Get user's profile to get organization
    const { data: profile, error: profileError } = await supabaseClient
      .from('profiles')
      .select('organization_id')
      .eq('id', user.id)
      .maybeSingle();

    if (profileError) {
      throw new Error('Error fetching profile: ' + profileError.message);
    }

    if (!profile || !profile.organization_id) {
      throw new Error('User profile or organization not found. Please visit Settings to set up your organization.');
    }

    // Use shared Instantly.ai API key from secrets
    const instantlyApiKey = Deno.env.get('INSTANTLY_API_KEY');
    
    if (!instantlyApiKey) {
      return new Response(
        JSON.stringify({ error: 'Instantly.ai API key not configured' }),
        { 
          status: 400, 
          headers: { ...corsHeaders, 'Content-Type': 'application/json' } 
        }
      );
    }

    console.log('Fetching campaigns from Instantly.ai...');

    // Fetch campaigns from Instantly.ai V2 API
    const instantlyResponse = await fetch(
      'https://api.instantly.ai/api/v2/campaigns?limit=100',
      {
        headers: {
          'Authorization': `Bearer ${instantlyApiKey}`,
          'Content-Type': 'application/json',
        },
      }
    );

    if (!instantlyResponse.ok) {
      const errorText = await instantlyResponse.text();
      console.error('Instantly.ai API error:', errorText);
      throw new Error(`Instantly.ai API error: ${instantlyResponse.status}`);
    }

    const campaignsData = await instantlyResponse.json();
    console.log('Received campaigns from API:', campaignsData?.items?.length || 0);

    const campaigns = campaignsData?.items || [];
    let syncedCount = 0;

    // Upsert campaigns in database
    for (const campaign of campaigns) {
      const campaignData = {
        organization_id: profile.organization_id,
        instantly_campaign_id: campaign.id,
        campaign_name: campaign.name,
        is_tracked: false, // Default to untracked for new campaigns
      };

      const { error: upsertError } = await supabaseClient
        .from('campaigns')
        .upsert(campaignData, { 
          onConflict: 'organization_id,instantly_campaign_id',
          ignoreDuplicates: true // Don't update existing campaigns
        });

      if (upsertError) {
        console.error('Error upserting campaign:', upsertError);
      } else {
        syncedCount++;
      }
    }

    console.log(`Campaign sync complete: ${syncedCount} campaigns`);

    // Return all campaigns from database for this organization
    const { data: dbCampaigns, error: dbError } = await supabaseClient
      .from('campaigns')
      .select('*')
      .eq('organization_id', profile.organization_id)
      .order('campaign_name');

    if (dbError) {
      throw dbError;
    }

    return new Response(
      JSON.stringify({ 
        success: true, 
        synced: syncedCount,
        campaigns: dbCampaigns 
      }),
      {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 200,
      }
    );
  } catch (error) {
    console.error('Error in fetch-instantly-campaigns:', error);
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
