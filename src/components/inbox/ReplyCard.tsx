import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { formatDistanceToNow } from "date-fns";
import { Building2, X, MessageCircle, Star } from "lucide-react";
import { capitalizeName } from "@/lib/utils";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { memo } from "react";

interface ReplyCardProps {
  id: string;
  leadName: string;
  companyName?: string;
  propertyName?: string;
  subject: string;
  bodyPreview: string;
  status: string;
  createdAt: string;
  isRead: boolean;
  campaignName?: string;
  isSelected: boolean;
  onClick: () => void;
  assignedTo?: string | null;
  assignedUserName?: string | null;
  currentUserId?: string;
  notes?: string | null;
  threadId?: string;
  messageCount?: number;
  isTopProperty?: boolean | null;
}

const statusConfig = {
  new: { label: "Not Handled", className: "bg-primary text-primary-foreground" },
  reviewing: { label: "Reviewing", className: "bg-warning text-warning-foreground" },
  assigned: { label: "Handled by Me", className: "bg-accent text-accent-foreground" },
  sales: { label: "Handled by Sales", className: "bg-success text-success-foreground" },
  sent_to_sales: { label: "Sent to Sales", className: "bg-accent text-accent-foreground" },
  rejected: { label: "Rejected", className: "bg-destructive text-destructive-foreground" },
  autoresponder: { label: "Autoresponder", className: "bg-secondary text-secondary-foreground" },
  done: { label: "Not Interested", className: "bg-muted text-muted-foreground" },
};

const ReplyCardComponent = ({
  id,
  leadName,
  companyName,
  propertyName,
  subject,
  bodyPreview,
  status,
  createdAt,
  isRead,
  campaignName,
  isSelected,
  onClick,
  assignedTo,
  assignedUserName,
  currentUserId,
  notes,
  threadId,
  messageCount = 1,
  isTopProperty,
}: ReplyCardProps) => {
  const handleDismissNewReply = async (e: React.MouseEvent) => {
    e.stopPropagation();
    
    try {
      const { error } = await supabase
        .from('replies')
        .update({ notes: null })
        .eq('id', id);
      
      if (error) throw error;
      
      toast.success("New reply marker dismissed");
    } catch (error) {
      console.error('Error dismissing new reply marker:', error);
      toast.error("Failed to dismiss marker");
    }
  };

  // Determine the status label based on assignment
  let statusLabel = statusConfig[status as keyof typeof statusConfig]?.label || "Not Handled";
  
  if (status === "assigned" && assignedTo) {
    if (assignedTo === currentUserId) {
      statusLabel = "Handled by You";
    } else if (assignedUserName) {
      statusLabel = `Handled by ${assignedUserName}`;
    } else {
      statusLabel = "Handled";
    }
  }
  
  const statusInfo = {
    label: statusLabel,
    className: statusConfig[status as keyof typeof statusConfig]?.className || statusConfig.new.className
  };

  return (
    <Card
      className={`p-4 cursor-pointer transition-all hover:shadow-md ${
        isSelected ? "border-primary shadow-md" : ""
      } ${!isRead ? "border-l-4 border-l-primary" : ""}`}
      onClick={onClick}
    >
      <div className="space-y-2">
        <div className="flex items-start justify-between gap-2">
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-semibold text-foreground truncate">{capitalizeName(leadName)}</h3>
              {!isRead && (
                <span className="h-2 w-2 rounded-full bg-primary flex-shrink-0" />
              )}
            </div>
            {companyName && (
              <div className="flex items-center gap-1 text-xs text-muted-foreground mt-0.5">
                <Building2 className="h-3 w-3" />
                <span className="truncate">{companyName}</span>
              </div>
            )}
            {propertyName && (
              <div className="flex items-center gap-1 text-xs text-muted-foreground mt-0.5">
                <span>🏠</span>
                <span className="truncate">{propertyName}</span>
              </div>
            )}
          </div>
        </div>
        
        <div className="flex items-center gap-2 flex-wrap">
          <Badge className={`${statusInfo.className} w-fit max-w-full text-xs`}>
            <span className="truncate">{statusInfo.label}</span>
          </Badge>
          {messageCount > 1 && (
            <Badge variant="outline" className="bg-blue-500/10 text-blue-700 dark:text-blue-400 border-blue-500/20 text-xs flex items-center gap-1">
              <MessageCircle className="h-3 w-3" />
              {messageCount} messages
            </Badge>
          )}
          {notes?.startsWith('[AUTO]') && (
            <Badge variant="outline" className="bg-orange-500/10 text-orange-700 dark:text-orange-400 border-orange-500/20 text-xs flex items-center gap-1">
              New Reply
              <button
                onClick={handleDismissNewReply}
                className="ml-1 hover:bg-orange-500/20 rounded-full p-0.5 transition-colors"
                aria-label="Dismiss new reply marker"
              >
                <X className="h-3 w-3" />
              </button>
            </Badge>
          )}
          {isTopProperty && (
            <Badge className="bg-gradient-to-r from-amber-500 to-yellow-600 text-white border-0 text-xs flex items-center gap-1">
              <Star className="h-3 w-3 fill-current" />
              Top Property
            </Badge>
          )}
        </div>

        <div className="space-y-1">
          <p className="text-xs font-medium text-foreground truncate">
            {subject || "(No subject)"}
          </p>
          <p className="text-xs text-muted-foreground line-clamp-2">
            {bodyPreview}
          </p>
        </div>

        <div className="flex items-center justify-between text-xs text-muted-foreground">
          <span>{formatDistanceToNow(new Date(createdAt), { addSuffix: true })}</span>
          {campaignName && (
            <Badge variant="outline" className="text-xs">
              {campaignName}
            </Badge>
          )}
        </div>
      </div>
    </Card>
  );
};

// Memoize component to prevent unnecessary re-renders
export const ReplyCard = memo(ReplyCardComponent, (prevProps, nextProps) => {
  // Only re-render if these key props change
  return (
    prevProps.id === nextProps.id &&
    prevProps.isSelected === nextProps.isSelected &&
    prevProps.status === nextProps.status &&
    prevProps.isRead === nextProps.isRead &&
    prevProps.notes === nextProps.notes &&
    prevProps.messageCount === nextProps.messageCount &&
    prevProps.assignedTo === nextProps.assignedTo &&
    prevProps.assignedUserName === nextProps.assignedUserName
  );
});
