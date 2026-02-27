import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.39.3";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

// Webhook URL for Lead Flow Handler - loaded from environment variable
const WEBHOOK_URL = Deno.env.get('LEAD_FLOW_WEBHOOK_URL');
if (!WEBHOOK_URL) {
  console.warn('LEAD_FLOW_WEBHOOK_URL environment variable not configured');
}

// Country code normalization map - All European countries
const COUNTRY_CODE_MAP: Record<string, string> = {
  // Western Europe
  'austria': 'AT', 'at': 'AT', 'österreich': 'AT', 'osterreich': 'AT',
  'germany': 'DE', 'de': 'DE', 'deutschland': 'DE',
  'switzerland': 'CH', 'ch': 'CH', 'schweiz': 'CH', 'suisse': 'CH', 'svizzera': 'CH',
  'netherlands': 'NL', 'nl': 'NL', 'nederland': 'NL', 'holland': 'NL',
  'belgium': 'BE', 'be': 'BE', 'belgique': 'BE', 'belgië': 'BE', 'belgie': 'BE',
  'luxembourg': 'LU', 'lu': 'LU', 'luxemburg': 'LU', 'lëtzebuerg': 'LU',
  'liechtenstein': 'LI', 'li': 'LI',
  'monaco': 'MC', 'mc': 'MC',
  
  // Southern Europe
  'italy': 'IT', 'it': 'IT', 'italia': 'IT', 'italien': 'IT',
  'spain': 'ES', 'es': 'ES', 'españa': 'ES', 'espana': 'ES', 'spanien': 'ES',
  'portugal': 'PT', 'pt': 'PT',
  'greece': 'GR', 'gr': 'GR', 'ελλάδα': 'GR', 'ellada': 'GR', 'hellas': 'GR',
  'cyprus': 'CY', 'cy': 'CY', 'κύπρος': 'CY', 'kypros': 'CY',
  'malta': 'MT', 'mt': 'MT',
  'andorra': 'AD', 'ad': 'AD',
  'san marino': 'SM', 'sm': 'SM',
  'vatican': 'VA', 'va': 'VA', 'vatican city': 'VA',
  
  // Central Europe
  'poland': 'PL', 'pl': 'PL', 'polska': 'PL', 'polen': 'PL',
  'czech republic': 'CZ', 'czechia': 'CZ', 'cz': 'CZ', 'česká republika': 'CZ', 'cesko': 'CZ',
  'slovakia': 'SK', 'sk': 'SK', 'slovensko': 'SK',
  'hungary': 'HU', 'hu': 'HU', 'magyarország': 'HU', 'magyarorszag': 'HU',
  'slovenia': 'SI', 'si': 'SI', 'slovenija': 'SI',
  'croatia': 'HR', 'hr': 'HR', 'hrvatska': 'HR',
  
  // Balkans
  'serbia': 'RS', 'rs': 'RS', 'srbija': 'RS', 'србија': 'RS',
  'bosnia and herzegovina': 'BA', 'ba': 'BA', 'bosnia': 'BA', 'bosna i hercegovina': 'BA',
  'montenegro': 'ME', 'me': 'ME', 'crna gora': 'ME', 'црна гора': 'ME',
  'north macedonia': 'MK', 'mk': 'MK', 'macedonia': 'MK', 'северна македонија': 'MK', 'severna makedonija': 'MK',
  'albania': 'AL', 'al': 'AL', 'shqipëri': 'AL', 'shqiperia': 'AL',
  'kosovo': 'XK', 'xk': 'XK', 'kosova': 'XK', 'косово': 'XK',
  'romania': 'RO', 'ro': 'RO', 'românia': 'RO', 'rumania': 'RO',
  'bulgaria': 'BG', 'bg': 'BG', 'българия': 'BG', 'balgariya': 'BG',
  
  // Nordic
  'sweden': 'SE', 'se': 'SE', 'sverige': 'SE', 'schweden': 'SE',
  'norway': 'NO', 'no': 'NO', 'norge': 'NO', 'norwegen': 'NO',
  'denmark': 'DK', 'dk': 'DK', 'danmark': 'DK', 'dänemark': 'DK', 'danemark': 'DK',
  'finland': 'FI', 'fi': 'FI', 'suomi': 'FI', 'finnland': 'FI',
  'iceland': 'IS', 'is': 'IS', 'ísland': 'IS', 'island': 'IS',
  
  // Baltic
  'estonia': 'EE', 'ee': 'EE', 'eesti': 'EE', 'estland': 'EE',
  'latvia': 'LV', 'lv': 'LV', 'latvija': 'LV', 'lettland': 'LV',
  'lithuania': 'LT', 'lt': 'LT', 'lietuva': 'LT', 'litauen': 'LT',
  
  // British Isles
  'united kingdom': 'GB', 'gb': 'GB', 'uk': 'GB', 'great britain': 'GB', 'england': 'GB', 'scotland': 'GB', 'wales': 'GB', 'northern ireland': 'GB',
  'ireland': 'IE', 'ie': 'IE', 'éire': 'IE', 'eire': 'IE', 'irland': 'IE',
  
  // Eastern Europe
  'ukraine': 'UA', 'ua': 'UA', 'україна': 'UA', 'ukraina': 'UA',
  'belarus': 'BY', 'by': 'BY', 'беларусь': 'BY', 'weissrussland': 'BY',
  'moldova': 'MD', 'md': 'MD', 'republica moldova': 'MD',
  
  // France
  'france': 'FR', 'fr': 'FR', 'frankreich': 'FR', 'francia': 'FR',
};

// Valid countries for webhook - All European countries (43 total)
const VALID_WEBHOOK_COUNTRIES = [
  // Western Europe
  'AT', 'DE', 'CH', 'NL', 'BE', 'LU', 'LI', 'MC',
  // Southern Europe
  'IT', 'ES', 'PT', 'GR', 'CY', 'MT', 'AD', 'SM', 'VA',
  // Central Europe
  'PL', 'CZ', 'SK', 'HU', 'SI', 'HR',
  // Balkans
  'RS', 'BA', 'ME', 'MK', 'AL', 'XK', 'RO', 'BG',
  // Nordic
  'SE', 'NO', 'DK', 'FI', 'IS',
  // Baltic
  'EE', 'LV', 'LT',
  // British Isles
  'GB', 'IE',
  // Eastern Europe
  'UA', 'BY', 'MD',
  // France
  'FR'
];

function getCountryCodeNormalized(country: string | null | undefined): string | null {
  if (!country) return null;
  const normalized = country.trim().toLowerCase();
  // Direct 2-letter code
  if (normalized.length === 2) {
    const code = normalized.toUpperCase();
    if (VALID_WEBHOOK_COUNTRIES.includes(code)) return code;
  }
  return COUNTRY_CODE_MAP[normalized] || null;
}

function isValidCountry(country: string | null | undefined): boolean {
  const code = getCountryCodeNormalized(country);
  return code !== null && VALID_WEBHOOK_COUNTRIES.includes(code);
}

// Extract booking URL from email body
function extractBookingUrlFromBody(body: string | null | undefined): string | null {
  if (!body) return null;
  const bookingRegex = /https?:\/\/(?:www\.)?booking\.com\/[^\s<>"')]+/i;
  const airbnbRegex = /https?:\/\/(?:www\.)?airbnb\.[a-z]+\/[^\s<>"')]+/i;
  const match = body.match(bookingRegex) || body.match(airbnbRegex);
  return match ? match[0] : null;
}

// Best-effort booking URL derivation for webhook payloads.
// We want to avoid sending booking_url=null when we already have a booking_id or a linked property URL.
function deriveBookingUrl(params: {
  enrichedData: any;
  linkedProperty: any | null;
  emailBody: string | null;
  countryCode: string | null;
}): string | null {
  const { enrichedData, linkedProperty, emailBody, countryCode } = params;

  const direct =
    enrichedData?.booking_url ||
    linkedProperty?.['Property URL'] ||
    extractBookingUrlFromBody(emailBody);

  if (direct && typeof direct === 'string') return direct;

  const bookingIdRaw =
    enrichedData?.booking_id ||
    enrichedData?.bookingId ||
    enrichedData?.booking_hotel_id ||
    enrichedData?.booking_hotel_slug;

  if (!bookingIdRaw || typeof bookingIdRaw !== 'string') return null;

  // Already a URL
  if (/^https?:\/\//i.test(bookingIdRaw)) return bookingIdRaw;

  const cleaned = bookingIdRaw
    .trim()
    .replace(/^\/+/, '')
    .replace(/\.html.*$/i, '');

  // If it already contains a country segment like "it/villa-xyz"
  if (cleaned.includes('/')) {
    return `https://www.booking.com/hotel/${cleaned}.html`;
  }

  const cc = countryCode ? countryCode.toLowerCase() : null;
  return cc
    ? `https://www.booking.com/hotel/${cc}/${cleaned}.html`
    : `https://www.booking.com/hotel/${cleaned}.html`;
}

// Format date for webhook
function formatOperationDate(date: Date): string {
  return `${(date.getMonth() + 1).toString().padStart(2, '0')}/${date.getDate().toString().padStart(2, '0')}/${date.getFullYear()}`;
}

interface WebhookPayload {
  actionType: string;
  organizationId: string;
  replyId: string;
  user: {
    email: string | null;
    hubspotOwnerId: string | null;
  };
  reply: any;
  property: any;
  contactInfo: any;
  bookingUrl: string | null;
  isTopProperty: boolean;
  operationDate: string;
  propertyName: string | null;
  assignedSalesRep: {
    name: string | null;
    email: string | null;
  };
}

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY')!;
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

    const authHeader = req.headers.get('Authorization');
    if (!authHeader) {
      return new Response(
        JSON.stringify({ error: 'Missing authorization header' }),
        { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const jwt = authHeader.replace('Bearer ', '');
    const payload = JSON.parse(atob(jwt.split('.')[1]));
    const userId = payload.sub;
    
    if (!userId) {
      console.error('No user ID in JWT payload');
      return new Response(
        JSON.stringify({ error: 'Invalid token' }),
        { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    console.log('Authenticated user:', userId);

    const { replyId, actionType, handleEntireThread = false, isTopProperty = false, group } = await req.json();
    console.log('Action requested:', { replyId, actionType, handleEntireThread, isTopProperty, group });

    if (!replyId || !actionType) {
      return new Response(
        JSON.stringify({ error: 'Missing required fields: replyId and actionType' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const supabaseAdmin = createClient(supabaseUrl, supabaseServiceKey);
    const supabaseUser = createClient(supabaseUrl, supabaseAnonKey, {
      global: {
        headers: {
          Authorization: authHeader
        }
      }
    });

    console.log('Processing request for user:', userId);

    const { data: profile, error: profileError } = await supabaseAdmin
      .from('profiles')
      .select('organization_id, full_name, first_name, last_name, email, hubspot_owner_id')
      .eq('id', userId)
      .single();

    if (profileError || !profile) {
      console.error('Error fetching profile:', profileError);
      return new Response(
        JSON.stringify({ error: 'User profile not found' }),
        { status: 404, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    console.log('User profile found:', profile);

    const { data: reply, error: replyError } = await supabaseAdmin
      .from('replies')
      .select('*')
      .eq('id', replyId)
      .single();

    if (replyError || !reply) {
      console.error('Error fetching reply:', replyError);
      return new Response(
        JSON.stringify({ error: 'Reply not found' }),
        { status: 404, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    console.log('Reply found:', replyId);

    const finalStatuses = ['rejected', 'sent_to_sales', 'skipped', 'autoresponder'];
    if (finalStatuses.includes(reply.status)) {
      console.error('Attempt to modify final status:', reply.status);
      return new Response(
        JSON.stringify({ 
          error: `Cannot modify reply with status: ${reply.status}. This reply has already been handled and is locked.`,
          currentStatus: reply.status
        }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    let repliesToUpdate = [replyId];
    if (handleEntireThread && reply.thread_id) {
      const { data: threadReplies } = await supabaseAdmin
        .from('replies')
        .select('id')
        .eq('thread_id', reply.thread_id)
        .eq('organization_id', profile.organization_id)
        .not('status', 'in', `(${finalStatuses.join(',')})`);
      
      if (threadReplies) {
        repliesToUpdate = threadReplies.map(r => r.id);
        console.log(`Handling entire thread: ${repliesToUpdate.length} replies`);
      }
    }

    const actionTypeMap: Record<string, { status: string, actionLogType: string }> = {
      'skip': { status: 'skipped', actionLogType: 'skipped' },
      'reject': { status: 'rejected', actionLogType: 'rejected' },
      'autoresponder': { status: 'autoresponder', actionLogType: 'autoresponder' },
      'handle_this': { status: 'assigned', actionLogType: 'assigned' },
      'sent_to_sales': { status: 'sent_to_sales', actionLogType: 'forward_to_sales' },
      'done': { status: 'done', actionLogType: 'done' }
    };

    const action = actionTypeMap[actionType.toLowerCase()];
    if (!action) {
      return new Response(
        JSON.stringify({ error: 'Invalid action type' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    console.log(`Updating ${repliesToUpdate.length} replies to status: ${action.status}`);

    const updateData: any = {
      status: action.status,
      updated_at: new Date().toISOString()
    };

    if (action.status === 'assigned') {
      updateData.assigned_to = userId;
      updateData.assigned_at = new Date().toISOString();
    }

    const { error: updateError } = await supabaseAdmin
      .from('replies')
      .update(updateData)
      .in('id', repliesToUpdate);

    if (updateError) {
      console.error('Error updating replies:', updateError);
      return new Response(
        JSON.stringify({ error: 'Failed to update reply status', details: updateError.message }),
        { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    console.log('Replies updated successfully');

    // Link property when reply is assigned (lookup only, no creation)
    let linkedProperty: any = null;
    if (action.status === 'assigned') {
      let existingProperty = null;
      let matchMethod = null;

      // Strategy 1: Lookup property by name
      if (reply.property_name) {
        console.log('Looking up property by name:', reply.property_name);
        
        const { data } = await supabaseAdmin
          .from('Properties')
          .select('*')
          .eq('organization_id', profile.organization_id)
          .ilike('"Property Name"', reply.property_name.trim())
          .not('"Property ID"', 'is', null)
          .not('"Property Country"', 'is', null)
          .neq('"Property Country"', 'Unknown')
          .limit(1)
          .maybeSingle();

        if (data) {
          existingProperty = data;
          matchMethod = 'by_property_name';
          console.log('Found property by name:', data['Property Name']);
        }
      }

      // Strategy 2: Lookup via lead_email → Hosts → Properties
      if (!existingProperty && reply.lead_email) {
        console.log('Looking up property by email→Hosts:', reply.lead_email);
        
        // Find Host by email
        const { data: host } = await supabaseAdmin
          .from('Hosts')
          .select('"Host UUID", "Host Email"')
          .eq('organization_id', profile.organization_id)
          .ilike('"Host Email"', reply.lead_email.trim())
          .limit(1)
          .maybeSingle();

        if (host) {
          console.log('Found host:', host['Host UUID']);
          
          // Find Property linked to this Host
          const { data } = await supabaseAdmin
            .from('Properties')
            .select('*')
            .eq('organization_id', profile.organization_id)
            .eq('"Host UUID"', host['Host UUID'])
            .not('"Property ID"', 'is', null)
            .not('"Property Country"', 'is', null)
            .neq('"Property Country"', 'Unknown')
            .limit(1)
            .maybeSingle();

          if (data) {
            existingProperty = data;
            matchMethod = 'by_email_to_host';
            console.log('Found property by email:', data['Property Name']);
          }
        }
      }

      if (existingProperty) {
        const propertyId = existingProperty['Property UUID'];
        linkedProperty = existingProperty;
        
        const { error: linkError } = await supabaseAdmin
          .from('replies')
          .update({ property_id: propertyId })
          .eq('id', replyId);
        
        if (!linkError) {
          console.log('Linked property to reply:', propertyId);
          
          await supabaseAdmin
            .from('action_logs')
            .insert({
              action_type: 'property_linked_to_reply',
              reply_id: replyId,
              performed_by: userId,
              organization_id: profile.organization_id,
              additional_data: {
                property_id: propertyId,
                property_name: existingProperty['Property Name'],
                match_method: matchMethod
              }
            });

          // If top property, mark the linked property
          if (isTopProperty) {
            await supabaseAdmin
              .from('Properties')
              .update({ is_top_property: true })
              .eq('Property UUID', propertyId);
            console.log('Marked property as top property:', propertyId);
          }
        } else {
          console.error('Error linking property:', linkError);
        }
      } else {
        console.log('No matching property found - leaving property_id as NULL');
      }
    }

    // Log action for all updated replies
    for (const rid of repliesToUpdate) {
      await supabaseAdmin
        .from('action_logs')
        .insert({
          action_type: action.actionLogType,
          reply_id: rid,
          performed_by: userId,
          organization_id: profile.organization_id,
          additional_data: {
            handled_entire_thread: handleEntireThread,
            thread_size: repliesToUpdate.length,
            is_top_property: isTopProperty
          }
        });
    }

    console.log('Action logs created');

    // ============ WEBHOOK SENDING LOGIC ============
    // Send webhook for assigned and sent_to_sales actions
    let webhookSent = false;
    let webhookError: string | null = null;
    
    if (action.status === 'assigned' || action.status === 'sent_to_sales') {
      console.log('Preparing to send webhook for action:', action.status);
      
      try {
        // Get enriched data from reply - if missing, try to enrich first
        let enrichedData = reply.instantly_data?.enriched || {};
        let enrichmentAttempted = false;
        let enrichmentResult: any = null;
        
        // If no enriched data exists, try to enrich on-demand
        // Trigger enrichment if booking_url is missing (the critical field for webhooks)
        if (!enrichedData.booking_url) {
          console.log('⚠️ Missing booking_url - attempting on-demand enrichment...');
          console.log('   Current enriched data:', {
            property_name: enrichedData.property_name || 'NOT SET',
            booking_url: 'MISSING',
            country: enrichedData.country || 'NOT SET'
          });
          console.log('   Reply property_name:', reply.property_name || 'NOT SET');
          console.log('   Reply lead_email:', reply.lead_email);
          
          enrichmentAttempted = true;
          
          try {
            const enrichResponse = await fetch(`${supabaseUrl}/functions/v1/enrich-reply-data`, {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                'Authorization': authHeader
              },
              body: JSON.stringify({ replyId })
            });
            
            if (enrichResponse.ok) {
              enrichmentResult = await enrichResponse.json();
              console.log('📦 On-demand enrichment response:', {
                hasPropertyData: !!enrichmentResult.propertyData,
                error: enrichmentResult.error || null,
                failureReason: enrichmentResult.failureReason || null,
                source: enrichmentResult.source || null
              });
              
              if (enrichmentResult.propertyData) {
                enrichedData = enrichmentResult.propertyData;
                console.log('✅ Enrichment SUCCESS - booking_url:', enrichedData.booking_url);
                
                // CRITICAL FIX: Re-fetch the reply from database to get freshest enriched data
                // The enrich-reply-data function updates the database, so we need the latest state
                console.log('🔄 Re-fetching reply to get updated enriched data from database...');
                const { data: updatedReply, error: refetchError } = await supabaseAdmin
                  .from('replies')
                  .select('*')
                  .eq('id', replyId)
                  .single();
                
                if (refetchError) {
                  console.error('❌ Failed to re-fetch reply after enrichment:', refetchError);
                } else if (updatedReply?.instantly_data?.enriched) {
                  // Use the freshest enriched data from database
                  const freshEnrichedData = updatedReply.instantly_data.enriched;
                  console.log('✅ Using fresh enriched data from database:', {
                    booking_url: freshEnrichedData.booking_url || 'NOT SET',
                    property_name: freshEnrichedData.property_name || 'NOT SET'
                  });
                  enrichedData = freshEnrichedData;
                  
                  // Also update linkedProperty if it was set during enrichment
                  if (updatedReply.property_id && !linkedProperty) {
                    const { data: freshLinkedProperty } = await supabaseAdmin
                      .from('Properties')
                      .select('*')
                      .eq('Property UUID', updatedReply.property_id)
                      .maybeSingle();
                    if (freshLinkedProperty) {
                      linkedProperty = freshLinkedProperty;
                      console.log('✅ Linked property found after enrichment:', linkedProperty['Property Name']);
                    }
                  }
                }
              } else {
                console.warn('⚠️ Enrichment returned NO property data');
                console.warn('   Failure reason:', enrichmentResult.failureReason || enrichmentResult.error || 'unknown');
              }
            } else {
              const errorText = await enrichResponse.text();
              console.error('❌ On-demand enrichment HTTP failed:', enrichResponse.status, errorText);
            }
          } catch (enrichError) {
            console.error('❌ Error during on-demand enrichment:', enrichError);
          }
        } else {
          console.log('✅ Enriched data already has booking_url:', {
            property_name: enrichedData.property_name || 'NOT SET',
            booking_url: enrichedData.booking_url.substring(0, 50) + '...'
          });
        }
        
        // If property was linked, use it; otherwise check if reply already had property_id
        if (!linkedProperty && reply.property_id) {
          const { data: existingLinkedProperty } = await supabaseAdmin
            .from('Properties')
            .select('*')
            .eq('Property UUID', reply.property_id)
            .maybeSingle();
          linkedProperty = existingLinkedProperty;
        }
        
        // Determine country from multiple sources
        const country = enrichedData.country || reply.country || linkedProperty?.['Property Country'] || null;
        const countryCode = getCountryCodeNormalized(country);
        
        // Get property name from multiple sources
        const propertyName = enrichedData.property_name || reply.property_name || linkedProperty?.['Property Name'] || null;
        
        // Get booking URL (critical for Lead Flow Handler)
        const bookingUrl = deriveBookingUrl({
          enrichedData,
          linkedProperty,
          emailBody: reply.body,
          countryCode,
        });

        // CRITICAL: Block webhook if booking URL is missing
        if (!bookingUrl) {
          console.error('🚫 BLOCKING webhook - Booking URL is MISSING after all fallbacks!');
          console.error('   📋 Debug context:');
          console.error('   - Reply ID:', replyId);
          console.error('   - Lead email:', reply.lead_email);
          console.error('   - Property name:', propertyName || 'NOT SET');
          console.error('   - enrichedData.booking_url:', enrichedData?.booking_url ?? 'null');
          console.error('   - enrichedData.booking_id:', enrichedData?.booking_id ?? 'null');
          console.error('   - linkedProperty URL:', linkedProperty?.['Property URL'] ?? 'null');
          console.error('   - Enrichment was attempted:', enrichmentAttempted);
          if (enrichmentResult) {
            console.error('   - Enrichment error:', enrichmentResult.error || 'none');
            console.error('   - Enrichment failure reason:', enrichmentResult.failureReason || 'none');
          }
          
          // Log the blocked webhook for traceability
          await supabaseAdmin
            .from('action_logs')
            .insert({
              action_type: 'lead_flow_webhook_blocked',
              reply_id: replyId,
              performed_by: userId,
              organization_id: profile.organization_id,
              additional_data: {
                reason: 'booking_url_missing',
                property_name: propertyName,
                lead_email: reply.lead_email,
                country: country,
                enrichment_attempted: enrichmentAttempted,
                enrichment_error: enrichmentResult?.error || null,
                enrichment_failure_reason: enrichmentResult?.failureReason || null,
              }
            });
          
          webhookError = 'Booking URL missing after enrichment - webhook blocked';
        } else if (!isValidCountry(country)) {
          // Check if country is valid for webhook
          console.warn('Skipping webhook - invalid or missing country:', country);
          webhookError = `Country not supported: ${country || 'missing'}`;
          
          // Log skipped webhook
          await supabaseAdmin
            .from('action_logs')
            .insert({
              action_type: 'lead_flow_webhook_skipped',
              reply_id: replyId,
              performed_by: userId,
              organization_id: profile.organization_id,
              additional_data: {
                reason: 'invalid_country',
                country_value: country,
                action_type: actionType
              }
            });
        } else {
          // Build webhook payload
          const webhookPayload: WebhookPayload = {
            actionType: actionType,
            organizationId: profile.organization_id,
            replyId: replyId,
            user: {
              email: profile.email,
              hubspotOwnerId: profile.hubspot_owner_id || null,
            },
            reply: {
              lead_email: reply.lead_email,
              lead_name: reply.lead_name,
              subject: reply.subject,
              body: reply.body,
              campaign_name: reply.campaign_name,
              instantly_data: {
                enriched: {
                  country: country,
                  booking_url: bookingUrl,
                  property_name: propertyName,
                  address_city_from_lead: enrichedData.address_city_from_lead || linkedProperty?.Province || null,
                  phone: enrichedData.phone || reply.corrected_contact_phone || null,
                  type_from_lead: enrichedData.type_from_lead || null,
                  rating: enrichedData.rating || null,
                  computed_score: enrichedData.computed_score || null,
                },
                country: country,
                campaign_name: reply.campaign_name,
              },
            },
            property: {
              name: propertyName,
              countryNormalized: countryCode,
              propertyClassification: group || "EXCLUSIVE_PLACE",
              touristLicense: "VUTVUT123123",
            },
            contactInfo: {
              name: reply.extracted_contact_name || reply.corrected_contact_name || reply.lead_name || null,
              phone: reply.corrected_contact_phone || enrichedData.phone || null,
            },
            bookingUrl: bookingUrl,
            isTopProperty: isTopProperty || linkedProperty?.is_top_property || false,
            operationDate: formatOperationDate(new Date()),
            propertyName: propertyName,
            assignedSalesRep: {
              name: null,
              email: null,
            },
          };
          
          // Log webhook attempt
          console.log('Sending webhook:', JSON.stringify({
            actionType: webhookPayload.actionType,
            organizationId: webhookPayload.organizationId,
            userEmail: webhookPayload.user.email,
            hasHubspotOwnerId: !!webhookPayload.user.hubspotOwnerId,
            country: webhookPayload.reply.instantly_data.enriched.country,
            propertyName: webhookPayload.propertyName,
            isTopProperty: webhookPayload.isTopProperty,
          }));
          
          // Send webhook if URL is configured
          if (!WEBHOOK_URL) {
            console.error('Cannot send webhook: LEAD_FLOW_WEBHOOK_URL not configured');
            webhookError = 'LEAD_FLOW_WEBHOOK_URL not configured';
            
            // Log the missing configuration error
            await supabaseAdmin
              .from('action_logs')
              .insert({
                action_type: 'lead_flow_webhook_failed',
                reply_id: replyId,
                performed_by: userId,
                organization_id: profile.organization_id,
                additional_data: {
                  error: 'LEAD_FLOW_WEBHOOK_URL environment variable not configured',
                  action_type_sent: actionType,
                  property_name: propertyName,
                  lead_email: reply.lead_email,
                }
              });
          } else {
            const webhookResponse = await fetch(WEBHOOK_URL, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(webhookPayload),
            });
            
            const webhookSuccess = webhookResponse.ok;
            const responseText = await webhookResponse.text();
            console.log(`Webhook ${webhookSuccess ? 'succeeded' : 'failed'}, status: ${webhookResponse.status}, response: ${responseText}`);
          
            if (webhookSuccess) {
              webhookSent = true;
              
              // Log success
              await supabaseAdmin
                .from('action_logs')
                .insert({
                  action_type: 'lead_flow_webhook_sent',
                  reply_id: replyId,
                  performed_by: userId,
                  organization_id: profile.organization_id,
                  additional_data: {
                    webhook_status: webhookResponse.status,
                    action_type_sent: actionType,
                    country: countryCode,
                    is_top_property: isTopProperty,
                  }
                });
            } else {
              webhookError = `Webhook failed with status ${webhookResponse.status}`;
              
              // Log failure
              await supabaseAdmin
                .from('action_logs')
                .insert({
                  action_type: 'lead_flow_webhook_failed',
                  reply_id: replyId,
                  performed_by: userId,
                  organization_id: profile.organization_id,
                  additional_data: {
                    webhook_status: webhookResponse.status,
                    error: responseText,
                    action_type_sent: actionType,
                  }
                });
            }
          }
        }
      } catch (err) {
        console.error('Error sending webhook:', err);
        webhookError = err instanceof Error ? err.message : 'Unknown webhook error';
        
        // Log error
        await supabaseAdmin
          .from('action_logs')
          .insert({
            action_type: 'lead_flow_webhook_failed',
            reply_id: replyId,
            performed_by: userId,
            organization_id: profile.organization_id,
            additional_data: {
              error: webhookError,
              action_type_sent: actionType,
            }
          });
      }
    }

    return new Response(
      JSON.stringify({ 
        success: true, 
        message: `Successfully ${action.actionLogType} ${repliesToUpdate.length} reply(ies)`,
        updatedCount: repliesToUpdate.length,
        webhookSent,
        webhookError,
      }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );

  } catch (error) {
    console.error('Error in handle-reply function:', error);
    return new Response(
      JSON.stringify({ error: error instanceof Error ? error.message : 'Unknown error' }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
