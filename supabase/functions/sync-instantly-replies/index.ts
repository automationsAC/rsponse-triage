import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.38.0";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

// Map campaign name prefixes to country codes
const CAMPAIGN_PREFIX_TO_COUNTRY: Record<string, string> = {
  'IT': 'it',
  'ES': 'es',
  'DE': 'de',
  'PL': 'pl',
  'AT': 'at',
  'HR': 'hr',
  'FR': 'fr',
  'PT': 'pt',
  'NL': 'nl',
  'BE': 'be',
  'CH': 'ch',
  'CZ': 'cz',
  'HU': 'hu',
  'RO': 'ro',
  'BG': 'bg',
  'GR': 'gr',
  'SE': 'se',
  'NO': 'no',
  'DK': 'dk',
  'FI': 'fi',
  'GB': 'gb',
  'UK': 'gb',
  'IE': 'ie',
};

// Extract country code from campaign name
function extractCountryFromCampaignName(campaignName: string | null): string | null {
  if (!campaignName) return null;
  
  // Extract prefix before first dash or space: "IT-NewSalesFlow (automatic)" → "IT"
  const prefix = campaignName.split(/[-\s]/)[0].toUpperCase();
  return CAMPAIGN_PREFIX_TO_COUNTRY[prefix] || null;
}

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const supabaseClient = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
    );

    // Check if this is a cron job or user-initiated sync
    const requestBody = req.method === 'POST' ? await req.json().catch(() => ({})) : {};
    const isCronJob = requestBody.source === 'cron';
    
    let organizationId: string | null = null;
    let userId: string | null = null;

    if (isCronJob) {
      // Validate cron secret
      const cronSecret = req.headers.get('x-cron-secret');
      const expectedSecret = Deno.env.get('CRON_SECRET');
      
      if (!cronSecret || cronSecret !== expectedSecret) {
        console.error('Invalid cron secret');
        return new Response(
          JSON.stringify({ error: 'Unauthorized cron request' }),
          {
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
            status: 401,
          }
        );
      }
      
      console.log('🕐 Cron job triggered - syncing for all organizations');
      
      // For cron jobs, we'll sync all organizations
      // Get all organizations
      const { data: organizations, error: orgsError } = await supabaseClient
        .from('profiles')
        .select('organization_id')
        .not('organization_id', 'is', null);
      
      if (orgsError) {
        throw new Error('Error fetching organizations: ' + orgsError.message);
      }
      
      // Get unique organization IDs
      const orgIds = [...new Set(organizations?.map(p => p.organization_id).filter(Boolean) || [])];
      
      if (orgIds.length === 0) {
        console.log('No organizations found to sync');
        return new Response(
          JSON.stringify({ success: true, message: 'No organizations to sync' }),
          {
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
            status: 200,
          }
        );
      }
      
      // For cron, sync the first organization (or implement loop for all)
      organizationId = orgIds[0] as string;
      console.log(`Syncing for organization: ${organizationId}`);
      
    } else {
      // User-initiated sync - require authentication
      const authHeader = req.headers.get('Authorization');
      if (!authHeader) {
        throw new Error('No authorization header');
      }

      const { data: { user }, error: userError } = await supabaseClient.auth.getUser(
        authHeader.replace('Bearer ', '')
      );

      if (userError || !user) {
        throw new Error('Unauthorized');
      }

      userId = user.id;
      console.log('Syncing replies for user:', userId);

      // Get user's profile to get organization
      const { data: profile, error: profileError } = await supabaseClient
        .from('profiles')
        .select('organization_id')
        .eq('id', userId)
        .maybeSingle();

      if (profileError) {
        throw new Error('Error fetching profile: ' + profileError.message);
      }

      if (!profile || !profile.organization_id) {
        throw new Error('User profile or organization not found. Please visit Settings to set up your organization.');
      }
      
      organizationId = profile.organization_id;
    }

    if (!organizationId) {
      throw new Error('No organization ID found');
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

    console.log('Fetching emails from Instantly.ai...');

    // Fetch new replies from Instantly.ai V2 API
    // Using email_type=received to get only received emails (replies)
    const instantlyResponse = await fetch(
      'https://api.instantly.ai/api/v2/emails?email_type=received&limit=50&sort_order=desc',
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

    const emailsData = await instantlyResponse.json();
    console.log('Received emails from API:', emailsData?.items?.length || 0);

    const emails = emailsData?.items || [];
    let syncedCount = 0;
    let newCount = 0;

    // Fetch and sync sending accounts from Instantly
    try {
      console.log('Fetching sending accounts from Instantly...');
      const accountsResponse = await fetch(
        'https://api.instantly.ai/api/v2/account/listaccount',
        {
          method: 'GET',
          headers: {
            'Authorization': `Bearer ${instantlyApiKey}`,
          },
        }
      );

      console.log('Accounts API response status:', accountsResponse.status);
      
      if (accountsResponse.ok) {
        const accountsData = await accountsResponse.json();
        console.log('Raw accounts response:', JSON.stringify(accountsData).substring(0, 200));
        
        // The response is an array of accounts directly
        const accounts = Array.isArray(accountsData) ? accountsData : [];
        console.log('Found sending accounts:', accounts.length);

        // Upsert sending accounts
        if (accounts.length > 0) {
          for (const account of accounts) {
            console.log('Processing account:', account.email, account.first_name, account.last_name);
            
            const firstName = account.first_name || 
                            account.name?.split(' ')[0] || 
                            account.email?.split('@')[0]?.split('.')[0];
            
            const displayName = account.name || 
                              (account.first_name && account.last_name ? 
                                `${account.first_name} ${account.last_name}` : 
                                account.first_name || account.email);
            
            const { error: upsertError } = await supabaseClient
              .from('sending_accounts')
              .upsert({
                organization_id: organizationId,
                email: account.email,
                first_name: firstName,
                last_name: account.last_name,
                display_name: displayName,
                instantly_account_data: account,
              }, {
                onConflict: 'organization_id,email'
              });
            
            if (upsertError) {
              console.error('Error upserting account:', account.email, upsertError);
            }
          }
          console.log('✓ Synced', accounts.length, 'sending accounts successfully');
        } else {
          console.log('⚠️ No sending accounts found in API response');
        }
      } else {
        const errorText = await accountsResponse.text();
        console.error('Accounts API error:', accountsResponse.status, errorText);
      }
    } catch (error) {
      console.error('❌ Error syncing sending accounts:', error);
      // Don't fail the whole sync if account sync fails
    }

    // Get tracked campaigns for this organization
    const { data: trackedCampaigns, error: campaignsError } = await supabaseClient
      .from('campaigns')
      .select('instantly_campaign_id, campaign_name')
      .eq('organization_id', organizationId)
      .eq('is_tracked', true);

    if (campaignsError) {
      console.error('Error fetching tracked campaigns:', campaignsError);
    }

    const trackedCampaignIds = new Set(
      trackedCampaigns?.map(c => c.instantly_campaign_id) || []
    );

    console.log('📋 Campaign Filter Configuration:');
    console.log(`  - Organization ID: ${organizationId}`);
    console.log(`  - Tracked campaigns count: ${trackedCampaigns?.length || 0}`);
    if (trackedCampaigns && trackedCampaigns.length > 0) {
      console.log('  - Tracked campaign names:', trackedCampaigns.map(c => c.campaign_name).join(', '));
      console.log('  - Tracked campaign IDs:', Array.from(trackedCampaignIds).join(', '));
    } else {
      console.log('  - ⚠️ No tracked campaigns found - will sync ALL campaigns');
    }

    // Get existing reply IDs to avoid re-syncing
    const { data: existingReplies } = await supabaseClient
      .from('replies')
      .select('instantly_email_id')
      .eq('organization_id', organizationId);

    const existingEmailIds = new Set(
      existingReplies?.map(r => r.instantly_email_id) || []
    );

    // Insert only NEW replies (don't update existing ones to preserve user changes)
    let skippedUntrackedCount = 0;
    let skippedExistingCount = 0;
    
    for (const email of emails) {
      // Skip if already exists in database
      if (existingEmailIds.has(email.id)) {
        skippedExistingCount++;
        continue;
      }

      // STRICT WHITELIST: Only sync if campaign is explicitly tracked
      // This prevents untracked campaigns from being synced even if filter fails
      if (trackedCampaigns && trackedCampaigns.length > 0) {
        if (!email.campaign_id || !trackedCampaignIds.has(email.campaign_id)) {
          console.log(`⛔ Rejecting email from campaign: ${email.campaign_name || email.campaign_id || 'UNKNOWN'} (not in whitelist)`);
          skippedUntrackedCount++;
          continue;
        } else {
          console.log(`✓ Accepting email from tracked campaign: ${email.campaign_name}`);
        }
      } else {
        console.log('⚠️ No campaign filter active - accepting all campaigns');
      }

      // Check if there's a previous reply from the same email with a handled status
      const leadEmail = email.from_address_email || email.lead || 'unknown@example.com';
      const { data: previousReplies } = await supabaseClient
        .from('replies')
        .select('status, notes')
        .eq('organization_id', organizationId)
        .eq('lead_email', leadEmail)
        .in('status', ['rejected', 'autoresponder', 'done'])
        .order('updated_at', { ascending: false })
        .limit(1);

      const previousReply = previousReplies?.[0];
      let status = 'new';
      let notes = null;
      
      // If previously handled, inherit that status but mark as new reply
      if (previousReply) {
        status = previousReply.status;
        notes = `[AUTO] New reply received after ${previousReply.status}. Previous notes: ${previousReply.notes || 'None'}`;
        console.log(`Lead ${leadEmail} was previously ${previousReply.status}, inheriting status`);
      }

      // Derive country from campaign name prefix
      const derivedCountry = extractCountryFromCampaignName(email.campaign_name);
      if (derivedCountry) {
        console.log(`🌍 Derived country from campaign "${email.campaign_name}": ${derivedCountry}`);
      }

      const replyData = {
        instantly_email_id: email.id,
        campaign_id: email.campaign_id,
        campaign_name: email.campaign_name,
        lead_email: leadEmail,
        lead_name: email.from_address_json?.[0]?.[0] || email.lead || email.from_address_email,
        company_name: email.company_name,
        company_domain: email.company_domain,
        subject: email.subject,
        body: email.body?.text || email.body?.html || '',
        thread_id: email.thread_id,
        status: status,
        is_read: false, // Always mark as unread for new replies, even if inheriting status
        email_timestamp: email.timestamp_email || email.timestamp_created || new Date().toISOString(),
        instantly_data: email,
        organization_id: organizationId,
        notes: notes,
        country: derivedCountry, // Set country from campaign name prefix
      };

      const { data: insertedReply, error: insertError } = await supabaseClient
        .from('replies')
        .insert(replyData)
        .select('id')
        .single();

      if (insertError) {
        console.error('Error inserting reply:', insertError);
      } else {
        syncedCount++;
        newCount++;
        
        // Queue enrichment asynchronously (fire-and-forget) to avoid blocking sync
        if (insertedReply?.id) {
          supabaseClient.functions.invoke('enrich-reply-data', {
            body: { replyId: insertedReply.id }
          }).then(({ error }) => {
            if (error) {
              console.error(`Failed to enrich reply ${insertedReply.id}:`, error);
            } else {
              console.log(`✓ Enriched reply ${insertedReply.id}`);
            }
          }).catch(err => {
            console.error(`Error enriching reply ${insertedReply.id}:`, err);
          });
        }
      }
    }

    console.log('📊 Sync Summary:');
    console.log(`  - Total emails fetched: ${emails.length}`);
    console.log(`  - Skipped (already exist): ${skippedExistingCount}`);
    console.log(`  - Skipped (untracked campaigns): ${skippedUntrackedCount}`);
    console.log(`  - Synced successfully: ${syncedCount}`);
    console.log(`  - New replies: ${newCount}`);

    return new Response(
      JSON.stringify({ 
        success: true, 
        synced: syncedCount,
        new: newCount,
        total: emails.length,
        skippedExisting: skippedExistingCount,
        skippedUntracked: skippedUntrackedCount
      }),
      {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 200,
      }
    );
  } catch (error) {
    console.error('Error in sync-instantly-replies:', error);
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
