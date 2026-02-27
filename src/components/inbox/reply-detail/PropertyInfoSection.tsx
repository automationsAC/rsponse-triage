import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Loader2, Building2 } from "lucide-react";
import { Reply } from "@/hooks/useInboxData";
import PropertyInfo from "../PropertyInfo";

interface PropertyInfoSectionProps {
  reply: Reply;
  isEnriching: boolean;
  linkedPropertyPhotos: string[];
}

export function PropertyInfoSection({ 
  reply, 
  isEnriching, 
  linkedPropertyPhotos 
}: PropertyInfoSectionProps) {
  const originalEmail = reply.instantly_data?.lead || reply.lead_email;
  const replyEmail = reply.lead_email;
  const emailsDiffer = originalEmail !== replyEmail;

  // Loading state
  if (isEnriching) {
    return (
      <Card className="p-4">
        <div className="flex items-center justify-center gap-2 text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" />
          <span>Loading property data...</span>
        </div>
      </Card>
    );
  }

  // Enriched property data available
  if (reply.instantly_data?.enriched) {
    return (
      <div className="space-y-3">
        {emailsDiffer && (
          <div className="bg-blue-500/10 border border-blue-500/20 rounded-lg p-3">
            <p className="text-xs text-blue-700 dark:text-blue-400 flex items-center gap-2">
              <Building2 className="h-3.5 w-3.5" />
              <span>Property data shown for <span className="font-semibold">{originalEmail}</span> (the email we contacted)</span>
            </p>
          </div>
        )}
        
        <PropertyInfo 
          enrichedData={reply.instantly_data.enriched} 
          fallbackPhotos={linkedPropertyPhotos}
        />
      </div>
    );
  }

  // Fallback - old property linked by ID only
  if (reply.property_id) {
    return (
      <Card>
        <CardHeader>
          <h3 className="text-lg font-semibold flex items-center gap-2">
            <Building2 className="h-5 w-5 text-primary" />
            Property Linked
          </h3>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-muted-foreground">Property ID: {reply.property_id}</p>
        </CardContent>
      </Card>
    );
  }

  return null;
}
