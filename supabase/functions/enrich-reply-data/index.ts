import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    // Get Supabase clients
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY')!;
    
    // Check for authentication
    const authHeader = req.headers.get('Authorization');
    let userId: string | null = null;
    let isServiceRoleCall = false;
    
    if (authHeader) {
      const token = authHeader.replace('Bearer ', '');
      
      // Check if this is a service role call (internal edge function call)
      if (token === supabaseKey) {
        console.log('Service role call detected - skipping user auth');
        isServiceRoleCall = true;
      } else {
        // Create client with user's token for auth check
        const supabaseAuth = createClient(supabaseUrl, supabaseAnonKey, {
          global: { headers: { Authorization: authHeader } }
        });

        const { data: { user }, error: authError } = await supabaseAuth.auth.getUser();
        
        if (authError || !user) {
          console.error('Authentication failed:', authError);
          return new Response(
            JSON.stringify({ error: 'Unauthorized' }),
            { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
          );
        }
        
        userId = user.id;
        console.log('Authenticated user:', userId);
      }
    } else {
      console.error('No authorization header provided');
      return new Response(
        JSON.stringify({ error: 'Unauthorized' }),
        { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const { replyId } = await req.json();
    console.log('=== ENRICH REPLY START ===');
    console.log('Enriching reply:', replyId);

    // Use service role for data operations
    const supabase = createClient(supabaseUrl, supabaseKey);

    // Fetch the reply and verify user has access
    const { data: reply, error: replyError } = await supabase
      .from('replies')
      .select('*, organization_id')
      .eq('id', replyId)
      .single();

    if (replyError || !reply) {
      console.error('Reply not found:', replyError);
      return new Response(
        JSON.stringify({ error: 'Reply not found' }),
        { status: 404, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // For user-authenticated calls, verify user belongs to the same organization as the reply
    if (!isServiceRoleCall && userId) {
      const { data: profile, error: profileError } = await supabase
        .from('profiles')
        .select('organization_id')
        .eq('id', userId)
        .single();

      if (profileError || !profile) {
        console.error('Profile not found:', profileError);
        return new Response(
          JSON.stringify({ error: 'Forbidden' }),
          { status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      if (reply.organization_id !== profile.organization_id) {
        console.error('User organization does not match reply organization');
        return new Response(
          JSON.stringify({ error: 'Forbidden - Access denied to this reply' }),
          { status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }
    }

    console.log('Found reply for lead:', reply.lead_email);

    // ALWAYS extract contact name and phone from email signature using AI FIRST
    let extractedContactName = null;
    let extractedContactPhone = null;
    try {
      console.log('Extracting contact info from email signature...');
      
      // Parse email body to get only the reply part (not quoted original message)
      const parseEmailBody = (body: string) => {
        const lines = body.split('\n');
        const replyLines: string[] = [];
        let inOriginalMessage = false;

        for (const line of lines) {
          const trimmedLine = line.trim();
          
          // Detect start of quoted/original message
          if (
            trimmedLine.startsWith('>') ||
            /^On .+ wrote:$/i.test(trimmedLine) ||
            /^Am .+ schrieb .+:$/i.test(trimmedLine) ||
            /^El .+ escribió:$/i.test(trimmedLine) ||
            trimmedLine.startsWith('-----Original Message-----') ||
            (trimmedLine.startsWith('From:') && trimmedLine.includes('@')) ||
            /^\d{4}-\d{2}-\d{2} .+ <.+>:$/.test(trimmedLine) ||
            (trimmedLine.includes('wrote:') && trimmedLine.includes('<') && trimmedLine.includes('@'))
          ) {
            inOriginalMessage = true;
            break;
          }

          if (!inOriginalMessage) {
            replyLines.push(line);
          }
        }

        return replyLines.join('\n').trim();
      };

      const replyText = parseEmailBody(reply.body);
      console.log('Parsed reply text (first 300 chars):', replyText.substring(0, 300));
      
      const extractResponse = await fetch(`${supabaseUrl}/functions/v1/extract-contact-info`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${supabaseKey}`
        },
        body: JSON.stringify({ emailBody: replyText })
      });

      if (extractResponse.ok) {
        const extractData = await extractResponse.json();
        console.log('Extract response:', extractData);
        
        // Only use extracted data if confidence is not low
        if (extractData.confidence !== 'low') {
          if (extractData.full_name && !extractData.full_name.toLowerCase().includes('alohacamp')) {
            extractedContactName = extractData.full_name;
            console.log('Extracted contact name:', extractedContactName);
          }
          
          if (extractData.phone) {
            extractedContactPhone = extractData.phone;
            console.log('Extracted contact phone:', extractedContactPhone);
          }
        }
      } else {
        const errorText = await extractResponse.text();
        console.log('Failed to extract contact info:', extractResponse.status, errorText);
      }
    } catch (extractError) {
      console.error('Error calling extract-contact-info:', extractError);
    }

    // =====================
    // SUPPLEMENTARY ENRICHMENT (CUSTOM OVERRIDE)
    // =====================
    // If the lead exists in supplementary_lead_data, use it as the primary enrichment
    // source (especially useful when Booking10x matching fails).
    const extractImagesFromSupplementaryMetadata = (metadata: any): string[] => {
      if (!metadata || typeof metadata !== 'object') return [];
      const candidates: any[] = [];
      // common keys
      candidates.push((metadata as any).photos);
      candidates.push((metadata as any).images);
      candidates.push((metadata as any).photo_urls);
      candidates.push((metadata as any).image_urls);

      for (const value of candidates) {
        if (Array.isArray(value)) {
          return value
            .filter((v) => typeof v === 'string')
            .map((v) => v.trim())
            .filter((v) => v.length > 0 && /^https?:\/\//i.test(v));
        }
      }
      return [];
    };

    try {
      if (reply.organization_id) {
        const originalEmail = reply.instantly_data?.lead;
        const replyEmail = reply.lead_email;
        const searchEmails = [originalEmail, replyEmail]
          .filter((e): e is string => typeof e === 'string' && e.trim().length > 0)
          .map((e) => e.toLowerCase().trim());

        let supplementaryMatch: any | null = null;
        const tryFindSupplementary = async (email: string, constrainCampaign: boolean) => {
          let q = supabase
            .from('supplementary_lead_data')
            .select('campaign_name, host_email, host_name, host_phone, property_name, property_type, property_country, property_city, property_address, booking_url, notes, metadata, latitude, longitude, photos')
            .eq('organization_id', reply.organization_id)
            .ilike('host_email', email);

          if (
            constrainCampaign &&
            reply.campaign_name &&
            typeof reply.campaign_name === 'string' &&
            reply.campaign_name.trim().length > 0
          ) {
            q = q.eq('campaign_name', reply.campaign_name);
          }

          const { data: suppData, error: suppError } = await q
            .order('updated_at', { ascending: false })
            .limit(1);

          if (suppError) {
            console.error('Error checking supplementary_lead_data:', suppError);
            return null;
          }
          return suppData && suppData.length > 0 ? suppData[0] : null;
        };

        for (const email of searchEmails) {
          // 1) Prefer campaign match if reply has campaign_name
          supplementaryMatch = await tryFindSupplementary(email, true);
          if (supplementaryMatch) break;

          // 2) Fallback to any campaign (common when campaign names drift)
          supplementaryMatch = await tryFindSupplementary(email, false);
          if (supplementaryMatch) break;
        }

        if (supplementaryMatch) {
          console.log('✅ Supplementary match found for lead:', supplementaryMatch.host_email);
          console.log('   Campaign:', supplementaryMatch.campaign_name);
          console.log('   Property:', supplementaryMatch.property_name);
          console.log('   Lat/Lng:', supplementaryMatch.latitude, supplementaryMatch.longitude);
          console.log('   Photos:', supplementaryMatch.photos?.length || 0);

          // Use photos from dedicated column first, fallback to metadata extraction
          let images = supplementaryMatch.photos && Array.isArray(supplementaryMatch.photos) && supplementaryMatch.photos.length > 0
            ? supplementaryMatch.photos.filter((url: string) => typeof url === 'string' && url.startsWith('http'))
            : extractImagesFromSupplementaryMetadata(supplementaryMatch.metadata);

          const enrichedData = {
            property_name: supplementaryMatch.property_name,
            booking_url: supplementaryMatch.booking_url || null,
            booking_id: null,
            property_type: supplementaryMatch.property_type || 'n/a',
            images,
            description: null,
            rating: null,
            reviews: null,
            address_city_from_lead: supplementaryMatch.property_city || null,
            latitude: supplementaryMatch.latitude || null,
            longitude: supplementaryMatch.longitude || null,
            facilities: null,
            type_from_lead: supplementaryMatch.property_type || 'n/a',
            country: supplementaryMatch.property_country || null,
            company: 'n/a',
            phone: supplementaryMatch.host_phone || extractedContactPhone || null,
            computed_score: null,
            match_source: 'supplementary_lead_data',
            supplementary: {
              campaign_name: supplementaryMatch.campaign_name,
              property_address: supplementaryMatch.property_address || null,
              notes: supplementaryMatch.notes || null,
              metadata: supplementaryMatch.metadata || null,
            }
          };

          const updateData: any = {
            instantly_data: {
              ...(reply.instantly_data || {}),
              enriched: enrichedData,
            },
            extracted_contact_name: extractedContactName,
            property_name: supplementaryMatch.property_name || null,
            country: supplementaryMatch.property_country || null,
          };

          if (extractedContactPhone && !reply.corrected_contact_phone) {
            updateData.corrected_contact_phone = extractedContactPhone;
          }

          const { error: updateError } = await supabase
            .from('replies')
            .update(updateData)
            .eq('id', replyId);

          if (updateError) {
            console.error('ERROR updating reply with supplementary enrichment:', updateError);
          } else {
            console.log('✅ Reply enriched successfully (supplementary_lead_data)');
          }

          return new Response(
            JSON.stringify({
              reply: {
                ...reply,
                ...updateData,
              },
              propertyData: enrichedData,
              source: 'supplementary_lead_data',
            }),
            { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
          );
        }
      }
    } catch (suppErr) {
      console.error('Supplementary enrichment check failed:', suppErr);
    }

    // Connect to external Supabase database using client
    const externalDbUrl = 'https://gnctmvssbgbqralyuewh.supabase.co';
    const externalDbKey = Deno.env.get('EXTERNAL_DB_PASSWORD');
    
    if (!externalDbKey) {
      console.error('EXTERNAL_DB_PASSWORD not set');
      
      // Still update the reply with extracted contact info even if property DB not configured
      const updateData: any = { 
        extracted_contact_name: extractedContactName
      };
      
      if (extractedContactPhone && !reply.corrected_contact_phone) {
        updateData.corrected_contact_phone = extractedContactPhone;
      }
      
      if (extractedContactName || extractedContactPhone) {
        const { error: updateError } = await supabase.from('replies').update(updateData).eq('id', replyId);
        if (updateError) {
          console.error('ERROR updating reply with contact info:', updateError);
        }
      }
      
      return new Response(
        JSON.stringify({ 
          reply: {
            ...reply,
            ...updateData
          },
          propertyData: null,
          message: 'External database not configured'
        }),
        { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const externalSupabase = createClient(externalDbUrl, externalDbKey);

    // Auto-discover schema by querying sample data
    console.log('\n🔍 AUTO-DISCOVERING DATABASE SCHEMA...');
    let propertyNameColumn = 'property_name';
    let hostUuidColumn = 'host_uuid';
    
    try {
      const { data: sampleProperty, error: schemaError } = await externalSupabase
        .from('properties')
        .select('*')
        .limit(1)
        .maybeSingle();
      
      if (schemaError) {
        console.error('Schema discovery error:', schemaError);
      } else if (sampleProperty) {
        const columns = Object.keys(sampleProperty);
        console.log('Available property columns:', columns);
        
        // Smart column detection
        propertyNameColumn = columns.find(c => 
          ['property_name', 'name', 'title', 'property_title', 'listing_name'].includes(c.toLowerCase())
        ) || 'property_name';
        
        hostUuidColumn = columns.find(c => 
          ['host_uuid', 'host_id', 'owner_uuid', 'owner_id'].includes(c.toLowerCase())
        ) || 'host_uuid';
        
        console.log(`✅ Detected columns: property_name="${propertyNameColumn}", host_uuid="${hostUuidColumn}"`);
      }
    } catch (err) {
      console.error('Failed to discover schema:', err);
    }

    // Helper function to parse images from various formats
    const parseImages = (prop: any): string[] => {
      const images: string[] = [];
      
      // Check for singular image fields FIRST (most common in normalized databases)
      const singularFields = [
        'main_image_url', 'main_image', 'primary_image_url', 'primary_image',
        'image_url', 'image', 'thumbnail_url', 'cover_image', 'featured_image'
      ];
      
      for (const field of singularFields) {
        if (prop[field] && typeof prop[field] === 'string' && prop[field].startsWith('http')) {
          images.push(prop[field]);
          console.log(`   📸 Found singular image: ${field}`);
        }
      }
      
      // Try common plural image column patterns
      const imageFields = ['images', 'photos', 'photo_urls', 'image_urls', 'media', 'gallery'];
      for (const field of imageFields) {
        if (prop[field]) {
          const value = prop[field];
          if (Array.isArray(value)) {
            images.push(...value.filter(Boolean));
          } else if (typeof value === 'string') {
            try {
              const parsed = JSON.parse(value);
              if (Array.isArray(parsed)) {
                images.push(...parsed.filter(Boolean));
              }
            } catch {
              // Not JSON, could be comma-separated
              if (value.includes(',')) {
                images.push(...value.split(',').map(s => s.trim()).filter(Boolean));
              } else if (value.startsWith('http')) {
                images.push(value);
              }
            }
          } else if (typeof value === 'object' && value !== null) {
            // Object with numbered keys or similar
            const imgUrls = Object.values(value).filter((v): v is string => typeof v === 'string' && v.startsWith('http'));
            images.push(...imgUrls);
          }
          if (images.length > 0) break;
        }
      }
      
      // Also check for individual Photo URL columns (Photo URL 1, Photo URL 2, etc.)
      for (let i = 1; i <= 10; i++) {
        const field = `photo_url_${i}`;
        const altField = `photo url ${i}`;
        if (prop[field] && prop[field].startsWith('http')) {
          images.push(prop[field]);
        } else if (prop[altField] && prop[altField].startsWith('http')) {
          images.push(prop[altField]);
        }
      }
      
      return images.filter(Boolean);
    };

    // Helper function to normalize property names for better matching
    // Includes accent removal (diacritics → base letters) for better fuzzy matching
    const normalizePropertyName = (name: string): string => {
      return name
        .toLowerCase()
        .trim()
        // Remove diacritics/accents (é→e, ö→o, etc.)
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        // Common substitutions
        .replace(/[&]/g, 'and')
        .replace(/[''\-]/g, ' ')
        // Remove remaining special chars
        .replace(/[^a-z0-9\s]/g, '')
        .replace(/\s+/g, ' ')
        .trim();
    };
    
    console.log('📝 normalizePropertyName helper defined with accent removal');

    // Helper function to calculate string similarity (0-1)
    const calculateSimilarity = (str1: string, str2: string): number => {
      const longer = str1.length > str2.length ? str1 : str2;
      const shorter = str1.length > str2.length ? str2 : str1;
      
      if (longer.length === 0) return 1.0;
      
      const editDistance = (s1: string, s2: string): number => {
        const costs = [];
        for (let i = 0; i <= s1.length; i++) {
          let lastValue = i;
          for (let j = 0; j <= s2.length; j++) {
            if (i === 0) {
              costs[j] = j;
            } else if (j > 0) {
              let newValue = costs[j - 1];
              if (s1.charAt(i - 1) !== s2.charAt(j - 1)) {
                newValue = Math.min(Math.min(newValue, lastValue), costs[j]) + 1;
              }
              costs[j - 1] = lastValue;
              lastValue = newValue;
            }
          }
          if (i > 0) costs[s2.length] = lastValue;
        }
        return costs[s2.length];
      };
      
      return (longer.length - editDistance(longer, shorter)) / longer.length;
    };

    try {
      console.log('=== STARTING PROPERTY MATCHING ===');
      
      // Get emails to search
      const originalEmail = reply.instantly_data?.lead;
      const replyEmail = reply.lead_email;
      const searchEmails = [originalEmail, replyEmail].filter(e => e);
      
      console.log('📧 Emails to search:', searchEmails);
      
      let matchedProperty = null;
      let matchSource = null;
      
      // STRATEGY 1: Match by email to Host (MOST ACCURATE)
      console.log('\n🔍 STRATEGY 1: Matching by email to Host...');
      
      for (const email of searchEmails) {
        if (!email) continue;
        
        console.log(`   Checking host email: ${email}`);
        
        // Look up host by email in booking10x database
        const { data: hosts, error: hostError } = await externalSupabase
          .from('hosts')
          .select('uuid, email, first_name, last_name')
          .eq('email', email)
          .limit(1);
        
        if (hostError) {
          console.error('   Error querying Hosts:', hostError);
          continue;
        }
        
        if (hosts && hosts.length > 0) {
          const host = hosts[0];
          console.log(`   ✅ Found host: ${host.first_name} ${host.last_name} (${host.email})`);
          
          // Get property UUIDs from junction table
          const { data: propertyLinks, error: linkError } = await externalSupabase
            .from('property_hosts')
            .select('property_uuid, is_primary')
            .eq('host_uuid', host.uuid)
            .order('is_primary', { ascending: false });
          
          if (linkError) {
            console.error('   Error querying property_hosts:', linkError);
            continue;
          }
          
          if (propertyLinks && propertyLinks.length > 0) {
            console.log(`   ✅ Found ${propertyLinks.length} property link(s) via property_hosts`);
            const propertyUuids = propertyLinks.map(link => link.property_uuid);
            
            // Get property details using the UUIDs from junction table
            const { data: hostProperties, error: propError } = await externalSupabase
              .from('properties')
              .select('*')
              .in('uuid', propertyUuids);
            
            if (propError) {
              console.error('   Error querying properties:', propError);
              continue;
            }
            
            if (hostProperties && hostProperties.length > 0) {
              // Convert to standard format using discovered column names
              const prop = hostProperties[0];
              
              // Log all available columns for debugging booking_url
              console.log('   📋 Available property columns:', Object.keys(prop));
              console.log('   🔍 Checking for booking URL in columns:');
              console.log(`      - url: ${prop.url}`);
              console.log(`      - booking_url: ${prop.booking_url}`);
              console.log(`      - booking_link: ${prop.booking_link}`);
              console.log(`      - link: ${prop.link}`);
              console.log(`      - booking_id: ${prop.booking_id}`);
              console.log(`      - id: ${prop.id}`);
              
              const images = parseImages(prop);
              
              // Query property_media table for full gallery
              try {
                const { data: mediaData, error: mediaError } = await externalSupabase
                  .from('property_media')
                  .select('images')
                  .eq('property_uuid', prop.uuid)
                  .limit(1)
                  .single();
                
                if (mediaData && mediaData.images && Array.isArray(mediaData.images)) {
                  console.log(`   🖼️ Found ${mediaData.images.length} gallery images in property_media`);
                  images.push(...mediaData.images);
                } else if (mediaError) {
                  console.log(`   ℹ️ No property_media found:`, mediaError.message);
                }
              } catch (mediaErr: any) {
                console.log(`   ⚠️ Error querying property_media:`, mediaErr.message);
              }
              
              console.log(`   🖼️ Total ${images.length} images for property`);
              
              // Extract booking_id from various sources
              const bookingId = prop.booking_id || prop.id || prop.property_id || null;
              
              // Try to construct booking URL from booking_id if not directly available
              let bookingUrl = prop.url || prop.booking_url || prop.booking_link || null;
              if (!bookingUrl && bookingId && typeof bookingId === 'string') {
                // Construct booking.com URL from booking_id
                bookingUrl = `https://www.booking.com/hotel/${bookingId}.html`;
                console.log(`   🔗 Constructed booking URL from ID: ${bookingUrl}`);
              }
              
              // Also try to extract from images if they're from booking.com
              if (!bookingUrl && images.length > 0) {
                const bstaticImage = images.find(img => img.includes('bstatic.com'));
                if (bstaticImage) {
                  // Images from bstatic indicate this is a booking.com property
                  // Try to extract hotel ID from image URL pattern
                  const hotelIdMatch = bstaticImage.match(/\/hotel\/[^/]+\/(\d+)\./);
                  if (hotelIdMatch) {
                    console.log(`   🔍 Found hotel ID in image URL: ${hotelIdMatch[1]}`);
                  }
                }
              }
              
              matchedProperty = {
                uuid: prop.uuid,
                property_name: prop[propertyNameColumn],
                booking_url: bookingUrl,
                booking_id: bookingId,
                country: prop.country || prop.property_country || null,
                latitude: prop.latitude || prop.latitude_y || null,
                longitude: prop.longitude || prop.longitude_x || null,
                images: images,
                status: prop.status || null,
                property_type: prop.property_type || prop.type || null,
                description: prop.description || prop.full_description || null,
                rating: prop.rating || prop.average_property_rating || null,
                reviews: prop.reviews || prop.reviews_count || null,
                city: prop.city || prop.address_city_from_lead || null,
                company_name: prop.company_name || null,
                phone: prop.phone || null,
                computed_score: prop.computed_score || null,
              };
              matchSource = 'email_to_host';
              console.log(`   ✅ Found ${hostProperties.length} properties for host`);
              console.log(`   📍 Using property: ${matchedProperty.property_name}`);
              break;
            } else {
              console.log('   ⚠️ Properties query returned no results');
            }
          } else {
            console.log(`   ⚠️ No property links found in property_hosts for host`);
          }
        } else {
          console.log(`   ❌ No host found for email: ${email}`);
        }
      }
      
      // STRATEGY 2: Match by property name from campaign_leads (FALLBACK)
      if (!matchedProperty) {
        console.log('\n🔍 STRATEGY 2: Matching by property name from campaign_leads...');
        
        let campaignPropertyName = null;
        
        if (reply.organization_id) {
          // Check campaign_leads for property name
          for (const email of searchEmails) {
            if (!email) continue;
            
            const { data, error } = await supabase
              .from('campaign_leads')
              .select('property_name, lead_data')
              .eq('organization_id', reply.organization_id)
              .eq('lead_email', email)
              .maybeSingle();
            
            if (error) {
              console.error('   Error checking campaign_leads:', error);
            } else if (data?.property_name) {
              campaignPropertyName = data.property_name;
              console.log(`   ✅ Found campaign property name: ${campaignPropertyName}`);
              break;
            }
          }
        }
        
        if (campaignPropertyName) {
          console.log(`   🎯 Searching for property: "${campaignPropertyName}"`);
          
          const normalizedSearch = normalizePropertyName(campaignPropertyName);
          console.log(`   🔧 Normalized search: "${normalizedSearch}"`);
          
          // Query with ILIKE for initial filtering (using discovered column name)
          const { data: props, error: propError } = await externalSupabase
            .from('properties')
            .select('*')
            .ilike(propertyNameColumn, `%${campaignPropertyName}%`)
            .limit(10);
          
          if (propError) {
            console.error('   Error querying Properties:', propError);
          } else if (props && props.length > 0) {
            console.log(`   📋 Found ${props.length} candidate properties`);
            
            // Calculate similarity scores for all candidates (using discovered column)
            const scoredProps = props.map(p => ({
              property: p,
              exactMatch: p[propertyNameColumn]?.toLowerCase() === campaignPropertyName.toLowerCase(),
              normalizedMatch: normalizePropertyName(p[propertyNameColumn] || '') === normalizedSearch,
              similarity: calculateSimilarity(normalizedSearch, normalizePropertyName(p[propertyNameColumn] || '')),
              propertyName: p[propertyNameColumn] || 'Unknown'
            })).sort((a, b) => {
              // Prioritize: exact > normalized > similarity
              if (a.exactMatch && !b.exactMatch) return -1;
              if (!a.exactMatch && b.exactMatch) return 1;
              if (a.normalizedMatch && !b.normalizedMatch) return -1;
              if (!a.normalizedMatch && b.normalizedMatch) return 1;
              return b.similarity - a.similarity;
            });
            
            // Log all candidates with scores
            console.log('   📊 Property match scores:');
            scoredProps.forEach((scored, idx) => {
              console.log(`      ${idx + 1}. "${scored.propertyName}" (similarity: ${scored.similarity.toFixed(2)}${scored.exactMatch ? ', EXACT' : ''}${scored.normalizedMatch ? ', NORMALIZED' : ''})`);
            });
            
            // Use best match if similarity > 0.6
            const bestMatch = scoredProps[0];
            if (bestMatch.similarity > 0.6) {
              const prop = bestMatch.property;
              const images = parseImages(prop);
              console.log(`   🖼️  Found ${images.length} images for property`);
              
              // Extract booking_id from various sources
              const bookingId = prop.booking_id || prop.id || prop.property_id || null;
              
              // Try to construct booking URL from booking_id if not directly available
              let bookingUrl = prop.url || prop.booking_url || prop.booking_link || null;
              if (!bookingUrl && bookingId && typeof bookingId === 'string') {
                // Construct booking.com URL from booking_id
                bookingUrl = `https://www.booking.com/hotel/${bookingId}.html`;
                console.log(`   🔗 Constructed booking URL from ID: ${bookingUrl}`);
              }
              
              // Also try to extract from images if they're from booking.com
              if (!bookingUrl && images.length > 0) {
                const bstaticImage = images.find(img => img.includes('bstatic.com'));
                if (bstaticImage) {
                  console.log(`   🔍 Found bstatic.com images - property is from booking.com`);
                }
              }
              
              // Convert to standard format using discovered column names
              matchedProperty = {
                uuid: prop.uuid,
                property_name: prop[propertyNameColumn],
                booking_url: bookingUrl,
                booking_id: bookingId,
                country: prop.country || prop.property_country || null,
                latitude: prop.latitude || prop.latitude_y || null,
                longitude: prop.longitude || prop.longitude_x || null,
                images: images,
                status: prop.status || null,
                property_type: prop.property_type || prop.type || null,
                description: prop.description || prop.full_description || null,
                rating: prop.rating || prop.average_property_rating || null,
                reviews: prop.reviews || prop.reviews_count || null,
                city: prop.city || prop.address_city_from_lead || null,
                company_name: prop.company_name || null,
                phone: prop.phone || null,
                computed_score: prop.computed_score || null,
              };
              matchSource = bestMatch.exactMatch ? 'property_name_exact' : 'property_name_fuzzy';
              console.log(`   ✅ MATCHED: "${matchedProperty.property_name}" (${matchSource}, similarity: ${bestMatch.similarity.toFixed(2)})`);
            } else {
              console.log(`   ⚠️ Best match similarity too low: ${bestMatch.similarity.toFixed(2)} (threshold: 0.6)`);
              console.log(`      Best candidate was: "${bestMatch.propertyName}"`);
            }
          } else {
            console.log('   ❌ No properties found matching name');
          }
        } else {
          console.log('   ❌ No campaign lead data found - campaign leads need to be synced');
        }
      }
      
      // STRATEGY 3: Use property_name directly from reply (LAST RESORT)
      if (!matchedProperty && reply.property_name) {
        console.log('\n🔍 STRATEGY 3: Using property_name directly from reply...');
        console.log(`   🎯 Property name from reply: "${reply.property_name}"`);
        
        const normalizedSearch = normalizePropertyName(reply.property_name);
        console.log(`   🔧 Normalized search: "${normalizedSearch}"`);
        
        // Query with ILIKE for initial filtering
        const { data: props, error: propError } = await externalSupabase
          .from('properties')
          .select('*')
          .ilike(propertyNameColumn, `%${reply.property_name}%`)
          .limit(10);
        
        if (propError) {
          console.error('   Error querying Properties:', propError);
        } else if (props && props.length > 0) {
          console.log(`   📋 Found ${props.length} candidate properties`);
          
          // Calculate similarity scores for all candidates
          const scoredProps = props.map(p => ({
            property: p,
            exactMatch: p[propertyNameColumn]?.toLowerCase() === reply.property_name.toLowerCase(),
            normalizedMatch: normalizePropertyName(p[propertyNameColumn] || '') === normalizedSearch,
            similarity: calculateSimilarity(normalizedSearch, normalizePropertyName(p[propertyNameColumn] || '')),
            propertyName: p[propertyNameColumn] || 'Unknown'
          })).sort((a, b) => {
            // Prioritize: exact > normalized > similarity
            if (a.exactMatch && !b.exactMatch) return -1;
            if (!a.exactMatch && b.exactMatch) return 1;
            if (a.normalizedMatch && !b.normalizedMatch) return -1;
            if (!a.normalizedMatch && b.normalizedMatch) return 1;
            return b.similarity - a.similarity;
          });
          
          // Log all candidates with scores
          console.log('   📊 Property match scores:');
          scoredProps.forEach((scored, idx) => {
            console.log(`      ${idx + 1}. "${scored.propertyName}" (similarity: ${scored.similarity.toFixed(2)}${scored.exactMatch ? ', EXACT' : ''}${scored.normalizedMatch ? ', NORMALIZED' : ''})`);
          });
          
          // Use best match if similarity > 0.6
          const bestMatch = scoredProps[0];
          if (bestMatch.similarity > 0.6) {
            const prop = bestMatch.property;
            const images = parseImages(prop);
            console.log(`   🖼️  Found ${images.length} images for property`);
            
            // Query property_media table for full gallery
            try {
              const { data: mediaData, error: mediaError } = await externalSupabase
                .from('property_media')
                .select('images')
                .eq('property_uuid', prop.uuid)
                .limit(1)
                .single();
              
              if (mediaData && mediaData.images && Array.isArray(mediaData.images)) {
                console.log(`   🖼️ Found ${mediaData.images.length} gallery images in property_media`);
                images.push(...mediaData.images);
              } else if (mediaError) {
                console.log(`   ℹ️ No property_media found:`, mediaError.message);
              }
            } catch (mediaErr: any) {
              console.log(`   ⚠️ Error querying property_media:`, mediaErr.message);
            }
            
            // Extract booking_id from various sources
            const bookingId = prop.booking_id || prop.id || prop.property_id || null;
            
            // Try to construct booking URL from booking_id if not directly available
            let bookingUrl = prop.url || prop.booking_url || prop.booking_link || null;
            if (!bookingUrl && bookingId && typeof bookingId === 'string') {
              // Construct booking.com URL from booking_id
              bookingUrl = `https://www.booking.com/hotel/${bookingId}.html`;
              console.log(`   🔗 Constructed booking URL from ID: ${bookingUrl}`);
            }
            
            // Also try to extract from images if they're from booking.com
            if (!bookingUrl && images.length > 0) {
              const bstaticImage = images.find(img => img.includes('bstatic.com'));
              if (bstaticImage) {
                console.log(`   🔍 Found bstatic.com images - property is from booking.com`);
              }
            }
            
            // Convert to standard format
            matchedProperty = {
              uuid: prop.uuid,
              property_name: prop[propertyNameColumn],
              booking_url: bookingUrl,
              booking_id: bookingId,
              country: prop.country || prop.property_country || null,
              latitude: prop.latitude || prop.latitude_y || null,
              longitude: prop.longitude || prop.longitude_x || null,
              images: images,
              status: prop.status || null,
              property_type: prop.property_type || prop.type || null,
              description: prop.description || prop.full_description || null,
              rating: prop.rating || prop.average_property_rating || null,
              reviews: prop.reviews || prop.reviews_count || null,
              city: prop.city || prop.address_city_from_lead || null,
              company_name: prop.company_name || null,
              phone: prop.phone || null,
              computed_score: prop.computed_score || null,
            };
            matchSource = bestMatch.exactMatch ? 'reply_property_name_exact' : 'reply_property_name_fuzzy';
            console.log(`   ✅ MATCHED: "${matchedProperty.property_name}" (${matchSource}, similarity: ${bestMatch.similarity.toFixed(2)})`);
          } else {
            console.log(`   ⚠️ Best match similarity too low: ${bestMatch.similarity.toFixed(2)} (threshold: 0.6)`);
            console.log(`      Best candidate was: "${bestMatch.propertyName}"`);
          }
        } else {
          console.log('   ❌ No properties found matching reply property name');
        }
      }
      
      // If we found a property, enrich the reply
      if (matchedProperty) {
        console.log('\n✅ SUCCESS: Property matched via', matchSource);
        console.log('   Property:', matchedProperty.property_name);
        
        // Use images from matched property (no separate media table in booking10x)
        const propertyImages = matchedProperty.images || [];
        
        // Build enriched data
        const enrichedData = {
          property_name: matchedProperty.property_name,
          booking_url: matchedProperty.booking_url,
          booking_id: matchedProperty.booking_id,
          property_type: matchedProperty.property_type || 'n/a',
          images: propertyImages,
          description: matchedProperty.description || null,
          rating: matchedProperty.rating || null,
          reviews: matchedProperty.reviews || null,
          address_city_from_lead: matchedProperty.city || null,
          latitude: matchedProperty.latitude,
          longitude: matchedProperty.longitude,
          facilities: null,
          type_from_lead: matchedProperty.property_type || 'n/a',
          country: matchedProperty.country,
          company: matchedProperty.company_name || 'n/a',
          phone: matchedProperty.phone || extractedContactPhone || null,
          computed_score: matchedProperty.computed_score || null,
          match_source: matchSource,
        };
        
        // Update reply with enriched data
        const updateData: any = {
          instantly_data: {
            ...(reply.instantly_data || {}),
            enriched: enrichedData,
          },
          extracted_contact_name: extractedContactName,
          property_name: matchedProperty.property_name || null,
          country: matchedProperty.country || null,
        };
        
        if (extractedContactPhone && !reply.corrected_contact_phone) {
          updateData.corrected_contact_phone = extractedContactPhone;
        }
        
        const { error: updateError } = await supabase
          .from('replies')
          .update(updateData)
          .eq('id', replyId);
        
        if (updateError) {
          console.error('ERROR updating reply:', updateError);
        } else {
          console.log('✅ Reply enriched successfully');
        }
        
        return new Response(
          JSON.stringify({
            reply: {
              ...reply,
              ...updateData,
            },
            propertyData: enrichedData,
            source: matchSource,
          }),
          { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }
      
      // No match found
      console.log('\n❌ ENRICHMENT FAILED: No property match found');
      console.log('   Search details:');
      console.log('   - Reply ID:', replyId);
      console.log('   - Lead email:', reply.lead_email);
      console.log('   - Property name from reply:', reply.property_name || 'NOT SET');
      console.log('   Strategies tried:');
      console.log('   1. Email to Host matching - NO MATCH');
      console.log('   2. Property name from campaign_leads - NO MATCH');
      
      // Determine failure reason
      let failureReason = 'property_not_found_in_database';
      if (!reply.property_name) {
        failureReason = 'no_property_name_available';
      }
      
      // Store enrichment failure details in instantly_data for visibility
      const enrichmentFailureData = {
        enrichment_failed: true,
        enrichment_failure_reason: failureReason,
        enrichment_attempted_at: new Date().toISOString(),
        enrichment_search_params: {
          lead_email: reply.lead_email,
          property_name: reply.property_name || null,
        }
      };
      
      // Still update with extracted contact info AND failure metadata
      const updateData: any = {
        extracted_contact_name: extractedContactName,
        instantly_data: {
          ...(reply.instantly_data || {}),
          ...enrichmentFailureData,
        }
      };
      
      if (extractedContactPhone && !reply.corrected_contact_phone) {
        updateData.corrected_contact_phone = extractedContactPhone;
      }
      
      await supabase.from('replies').update(updateData).eq('id', replyId);
      console.log('📝 Stored enrichment failure metadata in instantly_data');
      
      return new Response(
        JSON.stringify({ 
          error: 'PROPERTY_NOT_FOUND',
          message: failureReason === 'no_property_name_available' 
            ? 'No property name available for this reply. Enrichment cannot proceed.'
            : 'Property not found in Booking10x database. The property may not exist or name may differ.',
          failureReason,
          reply: {
            ...reply,
            ...updateData
          },
          propertyData: null,
          needsSync: failureReason === 'no_property_name_available' ? false : true
        }),
        { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    } catch (error) {
      console.error('Database query error:', error);
      return new Response(
        JSON.stringify({ error: 'Database query failed' }),
        { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }
  } catch (error) {
    console.error('Unexpected error:', error);
    return new Response(
      JSON.stringify({ error: 'Internal server error' }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
