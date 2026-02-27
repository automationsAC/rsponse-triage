import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ChartContainer, ChartTooltip, ChartTooltipContent } from "@/components/ui/chart";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, ResponsiveContainer } from "recharts";
import { MapPin } from "lucide-react";
import { getCountryName } from "@/lib/countryMapping";

interface Reply {
  id: string;
  status: string;
  property_id: string | null;
  campaign_id: string | null;
  detected_region?: string;
}

interface Property {
  "Property UUID": string;
  "Property Country": string | null;
}

interface Campaign {
  id: string;
  campaign_name: string;
  instantly_campaign_id: string;
}

interface RejectionsByCountryProps {
  replies: Reply[];
  properties: Property[];
  campaigns: Campaign[];
}

// Extract country from campaign name
const extractCountryFromCampaignName = (campaignName?: string): string | null => {
  if (!campaignName) return null;
  
  // Match country codes: ES-, PL-, DE-, HR-, etc. at the start or with space
  const codeMatch = campaignName.match(/\b([A-Z]{2})[-\s]/);
  if (codeMatch) {
    const code = codeMatch[1];
    const countryName = getCountryName(code);
    return countryName !== code.toUpperCase() ? countryName : null;
  }
  
  // Match country names in text (case insensitive)
  const nameMatch = campaignName.match(/\b(Spain|Poland|Germany|France|Italy|Croatia|Portugal|Netherlands|Belgium|Austria|Switzerland|United Kingdom|Ireland|Sweden|Norway|Denmark|Finland)\b/i);
  if (nameMatch) {
    return nameMatch[1].charAt(0).toUpperCase() + nameMatch[1].slice(1).toLowerCase();
  }
  
  return null;
};

export function RejectionsByCountry({ replies, properties, campaigns }: RejectionsByCountryProps) {
  // Filter rejected replies
  const rejectedReplies = replies.filter(r => r.status === 'rejected');
  
  // Create lookup maps for performance
  const propertyCountryMap = new Map(
    properties.map(p => [p["Property UUID"], p["Property Country"]])
  );
  
  const campaignMap = new Map(
    campaigns.map(c => [c.instantly_campaign_id, c])
  );
  
  // Normalize country code to full name using centralized mapping
  const normalizeCountry = (country: string | null | undefined): string | null => {
    if (!country) return null;
    const countryName = getCountryName(country);
    // Return null if it's still just a code (mapping not found)
    return countryName !== country.toUpperCase() ? countryName : country;
  };

  // Waterfall logic: detected_region -> property country -> campaign country -> Unknown
  const getCountryForReply = (reply: Reply): string => {
    // 1. Try detected_region (most accurate, from enrichment)
    if (reply.detected_region) {
      const normalized = normalizeCountry(reply.detected_region);
      if (normalized) return normalized;
    }
    
    // 2. Try property country (from linked property)
    if (reply.property_id) {
      const propertyCountry = propertyCountryMap.get(reply.property_id);
      const normalized = normalizeCountry(propertyCountry);
      if (normalized) return normalized;
    }
    
    // 3. Extract from campaign name (immediate fallback)
    if (reply.campaign_id) {
      const campaign = campaignMap.get(reply.campaign_id);
      if (campaign) {
        const campaignCountry = extractCountryFromCampaignName(campaign.campaign_name);
        if (campaignCountry) return campaignCountry;
      }
    }
    
    // 4. Last resort
    return "Unknown";
  };
  
  // Count rejections by country using waterfall logic
  const countryStats = rejectedReplies.reduce((acc, reply) => {
    const country = getCountryForReply(reply);
    acc[country] = (acc[country] || 0) + 1;
    return acc;
  }, {} as Record<string, number>);
  
  // Convert to array and sort by count
  const chartData = Object.entries(countryStats)
    .map(([country, count]) => ({
      country: country === "Unknown" ? "Not Enriched" : country,
      rejections: count,
      percentage: ((count / rejectedReplies.length) * 100).toFixed(1)
    }))
    .sort((a, b) => b.rejections - a.rejections)
    .slice(0, 10); // Top 10 countries

  const chartConfig = {
    rejections: {
      label: "Rejections",
      color: "hsl(var(--chart-4))"
    }
  };

  if (rejectedReplies.length === 0) {
    return (
      <Card className="shadow-elegant">
        <CardHeader>
          <div className="flex items-center gap-2">
            <MapPin className="h-5 w-5 text-muted-foreground" />
            <CardTitle>Rejections by Country</CardTitle>
          </div>
        </CardHeader>
        <CardContent>
          <p className="text-center text-muted-foreground py-8">No rejections data available</p>
        </CardContent>
      </Card>
    );
  }

  // Count data sources
  const enrichedCount = rejectedReplies.filter(r => r.detected_region).length;
  const fromPropertyCount = rejectedReplies.filter(r => 
    !r.detected_region && r.property_id && propertyCountryMap.get(r.property_id)
  ).length;
  const fromCampaignCount = rejectedReplies.filter(r => {
    if (r.detected_region) return false;
    if (r.property_id && propertyCountryMap.get(r.property_id)) return false;
    if (!r.campaign_id) return false;
    const campaign = campaignMap.get(r.campaign_id);
    return campaign && extractCountryFromCampaignName(campaign.campaign_name);
  }).length;
  const unknownCount = countryStats["Unknown"] || 0;

  return (
    <Card className="shadow-elegant">
      <CardHeader>
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <MapPin className="h-5 w-5 text-muted-foreground" />
            <CardTitle>Rejections by Country</CardTitle>
          </div>
          <div className="text-sm text-muted-foreground">
            <div>Total: {rejectedReplies.length}</div>
            <div className="text-xs mt-1">
              {enrichedCount > 0 && <span className="text-green-600">{enrichedCount} enriched</span>}
              {fromPropertyCount > 0 && <span className="ml-2 text-blue-600">{fromPropertyCount} from property</span>}
              {fromCampaignCount > 0 && <span className="ml-2 text-orange-600">{fromCampaignCount} from campaign</span>}
              {unknownCount > 0 && <span className="ml-2 text-muted-foreground">{unknownCount} unknown</span>}
            </div>
          </div>
        </div>
      </CardHeader>
      <CardContent>
        <ChartContainer config={chartConfig} className="h-[300px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData} margin={{ top: 5, right: 10, left: 10, bottom: 60 }}>
              <CartesianGrid strokeDasharray="3 3" className="stroke-muted" />
              <XAxis 
                dataKey="country" 
                className="text-xs"
                tick={{ fill: "hsl(var(--muted-foreground))" }}
                angle={-45}
                textAnchor="end"
              />
              <YAxis 
                className="text-xs"
                tick={{ fill: "hsl(var(--muted-foreground))" }}
              />
              <ChartTooltip 
                content={<ChartTooltipContent />}
                formatter={(value: number, name: string, props: any) => [
                  `${value} rejections (${props.payload.percentage}%)`,
                  "Rejections"
                ]}
              />
              <Bar 
                dataKey="rejections" 
                fill="hsl(var(--chart-4))" 
                radius={[4, 4, 0, 0]}
              />
            </BarChart>
          </ResponsiveContainer>
        </ChartContainer>
        
        {/* Country breakdown table */}
        <div className="mt-6 space-y-2">
          {chartData.map((item) => (
            <div key={item.country} className="flex justify-between items-center text-sm">
              <span className="font-medium">{item.country}</span>
              <div className="flex items-center gap-2">
                <span className="text-muted-foreground">{item.rejections}</span>
                <span className="text-xs text-muted-foreground w-12 text-right">
                  {item.percentage}%
                </span>
              </div>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}
