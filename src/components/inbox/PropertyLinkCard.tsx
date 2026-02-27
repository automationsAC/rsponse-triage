import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Building2, ExternalLink, MapPin, Loader2 } from "lucide-react";
import { Link } from "react-router-dom";

interface PropertyLinkCardProps {
  propertyId: string | null | undefined;
}

const PIPELINE_STATUS_LABELS: Record<string, string> = {
  'not_started': 'Not Started',
  'link_sent': 'Link Sent',
  'followup_1': '1st Follow-up',
  'followup_2': '2nd Follow-up',
  'followup_3': '3rd Follow-up',
  'host_registered': 'Host Registered',
  'property_live': 'Property Live',
};

const PIPELINE_STATUS_COLORS: Record<string, string> = {
  'not_started': 'bg-muted text-muted-foreground',
  'link_sent': 'bg-blue-500 text-white',
  'followup_1': 'bg-yellow-500 text-white',
  'followup_2': 'bg-orange-500 text-white',
  'followup_3': 'bg-red-500 text-white',
  'host_registered': 'bg-purple-500 text-white',
  'property_live': 'bg-green-500 text-white',
};

export function PropertyLinkCard({ propertyId }: PropertyLinkCardProps) {
  const { data: property, isLoading } = useQuery({
    queryKey: ["property", propertyId],
    queryFn: async () => {
      if (!propertyId) return null;
      
      const { data, error } = await supabase
        .from("Properties")
        .select("*")
        .eq("Property UUID", propertyId)
        .single();
      
      if (error) throw error;
      return data;
    },
    enabled: !!propertyId,
  });

  if (!propertyId) return null;

  if (isLoading) {
    return (
      <Card className="border-l-4 border-l-blue-500">
        <CardContent className="p-4">
          <div className="flex items-center gap-2">
            <Loader2 className="h-4 w-4 animate-spin" />
            <span className="text-sm text-muted-foreground">Loading property information...</span>
          </div>
        </CardContent>
      </Card>
    );
  }

  if (!property) return null;

  const pipelineStatus = (property as any).sales_pipeline_status || 'not_started';
  const statusLabel = PIPELINE_STATUS_LABELS[pipelineStatus] || pipelineStatus;
  const statusColor = PIPELINE_STATUS_COLORS[pipelineStatus] || 'bg-muted';

  return (
    <Card className="border-l-4 border-l-blue-500">
      <CardContent className="p-4">
        <div className="space-y-3">
          <div className="flex items-start justify-between gap-4">
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 mb-2">
                <Building2 className="h-4 w-4 text-blue-500 shrink-0" />
                <h3 className="font-semibold text-sm">Linked Property</h3>
              </div>
              
              <div className="space-y-2">
                <div>
                  <div className="font-medium">{property["Property Name"]}</div>
                  {property["Property Country"] && (
                    <div className="flex items-center gap-1 text-sm text-muted-foreground">
                      <MapPin className="h-3 w-3" />
                      {property["Property Country"]}
                    </div>
                  )}
                </div>
                
                <div>
                  <div className="text-xs text-muted-foreground mb-1">Sales Pipeline Status:</div>
                  <Badge className={statusColor}>
                    {statusLabel}
                  </Badge>
                </div>
              </div>
            </div>

            {property["Photo URL 1"] && (
              <img 
                src={property["Photo URL 1"]} 
                alt={property["Property Name"]}
                className="w-20 h-20 object-cover rounded shrink-0"
                onError={(e) => {
                  e.currentTarget.style.display = 'none';
                }}
              />
            )}
          </div>

          <div className="flex gap-2 pt-2 border-t">
            <Button
              asChild
              size="sm"
              variant="outline"
              className="flex-1"
            >
              <Link to="/prospects" target="_blank">
                <ExternalLink className="h-3 w-3 mr-1" />
                View in CRM
              </Link>
            </Button>
            
            {property.latitude_y && property.longitude_x && (
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  window.open(
                    `https://www.google.com/maps?q=${property.latitude_y},${property.longitude_x}`,
                    '_blank'
                  );
                }}
              >
                <MapPin className="h-3 w-3 mr-1" />
                Map
              </Button>
            )}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
