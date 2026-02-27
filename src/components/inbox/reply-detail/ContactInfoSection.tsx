import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Edit, Mail } from "lucide-react";
import { Reply } from "@/hooks/useInboxData";
import { capitalizeName } from "@/lib/utils";

interface ContactInfoSectionProps {
  reply: Reply;
  onEditContact: () => void;
}

export function ContactInfoSection({ reply, onEditContact }: ContactInfoSectionProps) {
  // Helper to get display name - priority: corrected > extracted > from_address_json > lead_name > "Not Available"
  const getDisplayName = () => {
    if (reply.corrected_contact_name) return capitalizeName(reply.corrected_contact_name);
    if (reply.extracted_contact_name) return capitalizeName(reply.extracted_contact_name);
    if (reply.instantly_data?.from_address_json?.[0]?.name) {
      const senderName = reply.instantly_data.from_address_json[0].name;
      // Don't use sender name if it's just an email address
      if (senderName && !senderName.includes('@')) {
        return capitalizeName(senderName);
      }
    }
    // Use lead_name if it's not an email address
    if (reply.lead_name && !reply.lead_name.includes('@')) {
      return capitalizeName(reply.lead_name);
    }
    return 'Not Available';
  };

  // Helper to get display phone
  const getDisplayPhone = () => {
    if (reply.corrected_contact_phone) return reply.corrected_contact_phone;
    if (reply.instantly_data?.enriched?.phone) return reply.instantly_data.enriched.phone;
    return 'Not available';
  };

  const originalEmail = reply.instantly_data?.lead || reply.lead_email;
  const replyEmail = reply.lead_email;
  const emailsDiffer = originalEmail !== replyEmail;

  return (
    <div className="mx-3 sm:mx-4 md:mx-6 mb-4 bg-green-600/20 border-2 border-green-600/40 rounded-lg p-4">
      <div className="flex items-center justify-between mb-2">
        <h3 className="text-sm font-semibold text-foreground">Contact Information</h3>
        <Button
          variant="ghost"
          size="sm"
          onClick={onEditContact}
          className="h-8 gap-1"
        >
          <Edit className="h-3 w-3" />
          <span className="text-xs">Edit</span>
        </Button>
      </div>
      
      <div className="space-y-3">
        {emailsDiffer && (
          <div className="bg-orange-500/10 border border-orange-500/20 rounded p-2 mb-3">
            <p className="text-xs text-orange-700 dark:text-orange-400 flex items-center gap-1">
              <Mail className="h-3 w-3" />
              Note: This person replied from a different email address than we contacted
            </p>
          </div>
        )}
        
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-sm">
          <div>
            <p className="text-xs text-muted-foreground mb-1">Name</p>
            <p className="font-semibold text-foreground">{getDisplayName()}</p>
          </div>
          
          {emailsDiffer ? (
            <>
              <div>
                <p className="text-xs text-muted-foreground mb-1 flex items-center gap-1">
                  <span>Original Email</span>
                  <Badge variant="outline" className="text-[10px] px-1 py-0">Contacted</Badge>
                </p>
                <p className="font-medium text-foreground truncate text-xs">{originalEmail}</p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground mb-1 flex items-center gap-1">
                  <span>Reply Email</span>
                  <Badge variant="outline" className="text-[10px] px-1 py-0">Sender</Badge>
                </p>
                <p className="font-medium text-foreground truncate text-xs">{replyEmail}</p>
              </div>
            </>
          ) : (
            <div className="sm:col-span-2">
              <p className="text-xs text-muted-foreground mb-1">Email</p>
              <p className="font-medium text-foreground truncate">{reply.lead_email}</p>
            </div>
          )}
        </div>
        
        <div className="pt-2 border-t border-green-600/20">
          <p className="text-xs text-muted-foreground mb-1">Phone</p>
          <p className="font-medium text-foreground">{getDisplayPhone()}</p>
        </div>
      </div>
    </div>
  );
}
