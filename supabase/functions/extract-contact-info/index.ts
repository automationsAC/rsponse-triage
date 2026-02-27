import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    // Verify JWT authentication
    const authHeader = req.headers.get('Authorization');
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return new Response(
        JSON.stringify({ error: 'Authorization required' }),
        { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Validate the JWT using Supabase client
    const supabaseClient = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_ANON_KEY') ?? '',
      { global: { headers: { Authorization: authHeader } } }
    );

    const token = authHeader.replace('Bearer ', '');
    const { data: claimsData, error: claimsError } = await supabaseClient.auth.getClaims(token);
    
    if (claimsError || !claimsData?.claims?.sub) {
      console.error('JWT validation failed:', claimsError);
      return new Response(
        JSON.stringify({ error: 'Invalid authorization token' }),
        { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const userId = claimsData.claims.sub;
    console.log('Authenticated user:', userId);

    const { emailBody } = await req.json();
    
    if (!emailBody) {
      return new Response(
        JSON.stringify({ error: 'Email body is required' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
    if (!LOVABLE_API_KEY) {
      console.error('LOVABLE_API_KEY not configured');
      return new Response(
        JSON.stringify({ error: 'AI service not configured' }),
        { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    console.log('Extracting contact info from email body');

    // Call Lovable AI to extract structured contact information with retry logic
    let aiResponse;
    let retries = 3;
    
    while (retries > 0) {
      try {
        aiResponse = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${LOVABLE_API_KEY}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            model: "google/gemini-2.5-flash",
            messages: [
              {
                role: "system",
                content: "You are an expert at extracting contact information from email replies. Your job is to extract ONLY the sender's information from their reply, NOT from any quoted/forwarded messages."
              },
              {
                role: "user",
                content: `Extract the sender's contact information from this email reply.
...
Remember: You are looking for the SENDER's name, not AlohaCamp's representative!`
              }
            ],
            tools: [
              {
                type: "function",
                function: {
                  name: "extract_contact_info",
                  description: "Extract contact information from email signature",
                  parameters: {
                    type: "object",
                    properties: {
                      full_name: {
                        type: "string",
                        description: "The person's full name (first and last name). Return null if name is from AlohaCamp or if not found."
                      },
                      phone: {
                        type: "string",
                        description: "The person's phone number in international format if possible. Return null if not found."
                      },
                      confidence: {
                        type: "string",
                        enum: ["high", "medium", "low"],
                        description: "Confidence level of the extraction"
                      }
                    },
                    required: ["full_name", "phone", "confidence"],
                    additionalProperties: false
                  }
                }
              }
            ],
            tool_choice: { type: "function", function: { name: "extract_contact_info" } }
          }),
        });
        
        // If successful, break out of retry loop
        if (aiResponse.ok) {
          break;
        }
        
        // If 503 or 500, retry
        if (aiResponse.status === 503 || aiResponse.status === 500) {
          retries--;
          if (retries > 0) {
            console.log(`AI gateway error ${aiResponse.status}, retrying... (${retries} attempts left)`);
            await new Promise(resolve => setTimeout(resolve, 1000)); // Wait 1 second before retry
            continue;
          }
        }
        
        // For other errors, break and handle below
        break;
      } catch (fetchError) {
        retries--;
        if (retries > 0) {
          console.log(`Network error calling AI gateway, retrying... (${retries} attempts left)`, fetchError);
          await new Promise(resolve => setTimeout(resolve, 1000));
          continue;
        }
        throw fetchError;
      }
    }

    if (!aiResponse) {
      console.error('AI gateway request failed after retries');
      return new Response(
        JSON.stringify({ error: 'AI service temporarily unavailable. Please try again in a moment.' }),
        { status: 503, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }
    
    if (!aiResponse.ok) {
      const errorText = await aiResponse.text();
      console.error('AI gateway error:', aiResponse.status, errorText);
      
      if (aiResponse.status === 429) {
        return new Response(
          JSON.stringify({ error: 'Rate limit exceeded. Please try again later.' }),
          { status: 429, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }
      
      if (aiResponse.status === 402) {
        return new Response(
          JSON.stringify({ error: 'AI credits exhausted. Please add funds to your workspace.' }),
          { status: 402, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }
      
      if (aiResponse.status === 503 || aiResponse.status === 500) {
        return new Response(
          JSON.stringify({ error: 'AI service temporarily unavailable. Please try again in a moment.' }),
          { status: 503, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      return new Response(
        JSON.stringify({ error: 'Failed to extract contact information' }),
        { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const aiData = await aiResponse.json();
    console.log('AI response:', JSON.stringify(aiData));

    // Extract the structured data from tool call
    const toolCall = aiData.choices?.[0]?.message?.tool_calls?.[0];
    if (toolCall?.function?.arguments) {
      const extractedData = JSON.parse(toolCall.function.arguments);
      console.log('Extracted contact info:', extractedData);
      
      // Validate and clean extracted data
      let fullName = extractedData.full_name || null;
      let phone = extractedData.phone || null;
      
      // Additional validation: reject names containing "AlohaCamp" or common keywords
      if (fullName) {
        const nameLower = fullName.toLowerCase().trim();
        const nameUpper = fullName.toUpperCase().trim();
        
        // List of names/patterns to reject
        const rejectedPatterns = [
          'alohacamp',
          'from alohacamp',
          'adrian',  // Common AlohaCamp signature
          'de alohacamp',
          'explorealohacamp',
          'explore alohacamp'
        ];
        
        const shouldReject = rejectedPatterns.some(pattern => 
          nameLower.includes(pattern) || nameLower === pattern
        );
        
        if (shouldReject) {
          console.log('Rejected name - matches AlohaCamp signature pattern:', fullName);
          fullName = null;
        }
      }
      
      // If we rejected the name, set confidence to low
      const finalConfidence = fullName ? extractedData.confidence : 'low';
      
      // Clean phone number
      if (phone) {
        // Remove common phone prefixes/labels
        phone = phone.replace(/^(tel:|phone:|móvil:|teléfono:)\s*/i, '').trim();
        console.log('Cleaned phone number:', phone);
      }
      
      return new Response(
        JSON.stringify({
          full_name: fullName,
          phone: phone,
          confidence: finalConfidence
        }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    console.log('No contact info extracted');
    return new Response(
      JSON.stringify({ full_name: null, phone: null, confidence: 'low' }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );

  } catch (error) {
    console.error('Error in extract-contact-info:', error);
    return new Response(
      JSON.stringify({ error: error instanceof Error ? error.message : 'Unknown error' }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});