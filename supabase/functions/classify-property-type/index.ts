import { serve } from "https://deno.land/std@0.190.0/http/server.ts";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const { propertyData } = await req.json();
    console.log('Classifying property type for:', propertyData?.property_name);

    const LOVABLE_API_KEY = Deno.env.get('LOVABLE_API_KEY');
    if (!LOVABLE_API_KEY) {
      throw new Error('LOVABLE_API_KEY not configured');
    }

    // Prepare property information for classification
    const propertyInfo = `
Property Name: ${propertyData?.property_name || 'Unknown'}
Type: ${propertyData?.type_from_lead || 'Unknown'}
Description: ${propertyData?.description || 'No description'}
Facilities: ${propertyData?.facilities ? JSON.stringify(propertyData.facilities) : 'None listed'}
    `.trim();

    const response = await fetch('https://ai.gateway.lovable.dev/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${LOVABLE_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: 'google/gemini-2.5-flash',
        messages: [
          {
            role: 'system',
            content: 'You are a property classification expert. Classify properties into exactly one of these categories: EXCLUSIVE_PLACE, ROOMS, VEHICLE, or CAMPING. Respond with ONLY the category name, nothing else.'
          },
          {
            role: 'user',
            content: `Classify this property into one category:

${propertyInfo}

Classification rules:
- EXCLUSIVE_PLACE: Entire properties like villas, houses, apartments, glamping sites, unique accommodations (treehouses, tiny houses, etc.)
- ROOMS: Individual rooms in hotels, hostels, B&Bs, guesthouses, or shared accommodations
- VEHICLE: RVs, campervans, caravans, motorhomes, or any mobile accommodation
- CAMPING: Tent camping spots, campsites, camping pitches (without permanent structures)

Respond with ONLY one of: EXCLUSIVE_PLACE, ROOMS, VEHICLE, CAMPING`
          }
        ],
        temperature: 0.3,
        max_tokens: 50
      }),
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.error('Lovable AI error:', response.status, errorText);
      throw new Error(`Lovable AI API error: ${response.status}`);
    }

    const data = await response.json();
    let classification = data.choices?.[0]?.message?.content?.trim() || 'EXCLUSIVE_PLACE';
    
    // Validate classification
    const validTypes = ['EXCLUSIVE_PLACE', 'ROOMS', 'VEHICLE', 'CAMPING'];
    if (!validTypes.includes(classification)) {
      console.warn(`Invalid classification received: ${classification}, defaulting to EXCLUSIVE_PLACE`);
      classification = 'EXCLUSIVE_PLACE';
    }

    console.log('Property classified as:', classification);

    return new Response(
      JSON.stringify({ classification }),
      {
        status: 200,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      }
    );

  } catch (error) {
    console.error('Error in classify-property-type:', error);
    const errorMessage = error instanceof Error ? error.message : 'Internal server error';
    return new Response(
      JSON.stringify({ error: errorMessage, classification: 'EXCLUSIVE_PLACE' }),
      {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      }
    );
  }
});
