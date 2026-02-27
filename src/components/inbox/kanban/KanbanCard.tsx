import { useState, useMemo } from "react";
import { useDraggable } from "@dnd-kit/core";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { Mail, Building2, MessageCircle, Clock, Send, Loader2, AlertTriangle } from "lucide-react";
import { formatDistanceToNow } from "date-fns";
import { Reply } from "@/hooks/useInboxData";

interface KanbanCardProps {
  reply: Reply;
  onClick: () => void;
  userId?: string;
  isCompact?: boolean;
  isAdmin?: boolean;
  onResendWebhook?: (replyId: string) => Promise<void>;
}

// Helper to extract booking URL from email body
function extractBookingUrlFromBody(body: string | null | undefined): string | null {
  if (!body) return null;
  const bookingRegex = /https?:\/\/(?:www\.)?booking\.com\/[^\s<>"')]+/i;
  const airbnbRegex = /https?:\/\/(?:www\.)?airbnb\.[a-z]+\/[^\s<>"')]+/i;
  const match = body.match(bookingRegex) || body.match(airbnbRegex);
  return match ? match[0] : null;
}

export const KanbanCard = ({ reply, onClick, userId, isCompact = false, isAdmin = false, onResendWebhook }: KanbanCardProps) => {
  const [isSendingWebhook, setIsSendingWebhook] = useState(false);
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({
    id: reply.id,
  });

  const style = transform
    ? {
        transform: `translate3d(${transform.x}px, ${transform.y}px, 0)`,
      }
    : undefined;

  // Use denormalized property_name field directly (fallback to enriched data for backwards compatibility)
  const propertyName = reply.property_name || reply.instantly_data?.enriched?.property_name;
  const timeAgo = formatDistanceToNow(new Date(reply.email_timestamp || reply.created_at), { addSuffix: true });

  // Check for missing required data (only for assigned status where webhook is needed)
  const missingDataWarnings = useMemo(() => {
    if (reply.status !== 'assigned' && reply.status !== 'sent_to_sales') return [];

    const warnings: string[] = [];

    // Prefer lightweight extracted field from the list query;
    // fall back to body regex when body is available.
    const bookingUrl = reply.booking_url || extractBookingUrlFromBody(reply.body);

    if (!bookingUrl) {
      warnings.push('Missing booking URL');
    }

    return warnings;
  }, [reply.status, reply.booking_url, reply.body]);

  const hasMissingData = missingDataWarnings.length > 0;

  // Compact card for narrow columns
  if (isCompact) {
    return (
      <Card
        ref={setNodeRef}
        style={style}
        {...attributes}
        {...listeners}
        onClick={onClick}
        className={`p-2 cursor-pointer hover:shadow-lg transition-all ${
          isDragging ? "opacity-50" : ""
        } ${!reply.is_read ? "border-primary" : ""} ${hasMissingData ? "border-amber-400 bg-amber-50/50 dark:bg-amber-950/20" : ""}`}
      >
        <div className="space-y-1.5">
          <div className="flex items-center gap-1.5">
            <Avatar className="h-6 w-6 flex-shrink-0">
              <AvatarFallback className="text-[10px]">
                {reply.lead_name?.substring(0, 2).toUpperCase() || "??"}
              </AvatarFallback>
            </Avatar>
            <span className="font-medium text-xs truncate flex-1">
              {reply.lead_name || "Unknown"}
            </span>
            {hasMissingData && (
              <TooltipProvider>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <AlertTriangle className="h-3.5 w-3.5 text-amber-500 flex-shrink-0" />
                  </TooltipTrigger>
                  <TooltipContent side="top" className="max-w-xs">
                    <p className="font-medium text-amber-600">Missing Data:</p>
                    <ul className="text-xs mt-1">
                      {missingDataWarnings.map((w, i) => (
                        <li key={i}>• {w}</li>
                      ))}
                    </ul>
                  </TooltipContent>
                </Tooltip>
              </TooltipProvider>
            )}
            {!reply.is_read && (
              <div className="h-1.5 w-1.5 rounded-full bg-primary flex-shrink-0" />
            )}
          </div>

          <div className="flex items-center gap-1 text-[10px] text-muted-foreground pl-7">
            <Clock className="h-2.5 w-2.5" />
            <span>{timeAgo}</span>
          </div>

          {/* Property name in compact view */}
          {propertyName && (
            <div className="flex items-center gap-1 text-[10px] text-muted-foreground pl-7 truncate">
              <span className="truncate">🏨 {propertyName}</span>
            </div>
          )}

          {reply.assigned_to === userId && (
            <Badge variant="default" className="text-[10px] h-4 px-1 ml-7">
              ME
            </Badge>
          )}
        </div>
      </Card>
    );
  }

  // Full card for wider columns
  return (
    <Card
      ref={setNodeRef}
      style={style}
      {...attributes}
      {...listeners}
      onClick={onClick}
      className={`p-3 cursor-pointer hover:shadow-lg transition-all ${
        isDragging ? "opacity-50" : ""
      } ${!reply.is_read ? "border-primary border-l-4" : ""} ${hasMissingData ? "border-amber-400 bg-amber-50/50 dark:bg-amber-950/20" : ""}`}
    >
      <div className="space-y-1.5">
        {/* Header row: Name + indicators */}
        <div className="flex items-center gap-2">
          <Avatar className="h-7 w-7 flex-shrink-0">
            <AvatarFallback className="text-[10px] font-medium">
              {reply.lead_name?.substring(0, 2).toUpperCase() || "??"}
            </AvatarFallback>
          </Avatar>
          <div className="flex-1 min-w-0">
            <span className="font-semibold text-sm block truncate">{reply.lead_name || "Unknown"}</span>
          </div>
          <div className="flex items-center gap-1 flex-shrink-0">
            {hasMissingData && (
              <TooltipProvider>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <AlertTriangle className="h-4 w-4 text-amber-500" />
                  </TooltipTrigger>
                  <TooltipContent side="top" className="max-w-xs">
                    <p className="font-medium text-amber-600">Missing Data:</p>
                    <ul className="text-xs mt-1">
                      {missingDataWarnings.map((w, i) => (
                        <li key={i}>• {w}</li>
                      ))}
                    </ul>
                  </TooltipContent>
                </Tooltip>
              </TooltipProvider>
            )}
            {isAdmin && (reply.status === 'assigned' || reply.status === 'sent_to_sales') && onResendWebhook && (
              <TooltipProvider>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-6 w-6 text-purple-600 hover:text-purple-700 hover:bg-purple-100"
                      disabled={isSendingWebhook}
                      onClick={async (e) => {
                        e.stopPropagation();
                        setIsSendingWebhook(true);
                        try {
                          await onResendWebhook(reply.id);
                        } finally {
                          setIsSendingWebhook(false);
                        }
                      }}
                    >
                      {isSendingWebhook ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Send className="h-3.5 w-3.5" />
                      )}
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent>Send Webhook Now</TooltipContent>
                </Tooltip>
              </TooltipProvider>
            )}
            {reply.assigned_to === userId && (
              <Badge variant="default" className="text-[10px] h-5 px-1.5">
                ME
              </Badge>
            )}
            {reply.assigned_to && reply.assigned_to !== userId && (
              <Badge variant="secondary" className="text-[10px] h-5 px-1.5">
                {reply.assigned_user_name?.split(' ')[0] || 'Assigned'}
              </Badge>
            )}
          </div>
        </div>

        {/* Email - always visible */}
        <div className="flex items-center gap-1.5 text-xs text-muted-foreground pl-9">
          <Mail className="h-3 w-3 flex-shrink-0" />
          <span className="truncate">{reply.lead_email}</span>
        </div>

        {/* Property name - key info, prominent display */}
        {propertyName && (
          <div className="pl-9">
            <span className="text-xs font-medium text-foreground/80 line-clamp-1">
              🏨 {propertyName}
            </span>
          </div>
        )}

        {/* Footer row: Time + Sales rep */}
        <div className="flex items-center justify-between pl-9 pt-1">
          <div className="flex items-center gap-1 text-[10px] text-muted-foreground">
            <Clock className="h-3 w-3" />
            <span>{timeAgo}</span>
          </div>
          <div className="flex items-center gap-1">
            {reply.assigned_sales_rep_id && (
              <Badge variant="outline" className="text-[10px] h-5 px-1.5 bg-green-50 border-green-200 text-green-700 dark:bg-green-950 dark:border-green-800 dark:text-green-400">
                👤 {reply.assigned_sales_rep_name?.split(' ')[0] || 'Sales'}
              </Badge>
            )}
          </div>
        </div>

        {/* Thread indicator - only if relevant */}
        {reply.notes?.includes('"isNewReply":true') && (
          <div className="flex items-center gap-1 text-[10px] text-primary pl-9">
            <MessageCircle className="h-3 w-3" />
            <span>New reply</span>
          </div>
        )}
      </div>
    </Card>
  );
};
