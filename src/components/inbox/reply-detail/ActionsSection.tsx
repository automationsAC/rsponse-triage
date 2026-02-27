import { useState } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import {
  ExternalLink,
  CheckCircle2,
  UserPlus,
  XCircle,
  Loader2,
  RefreshCw,
  Ban,
  Check,
  Star,
  Send,
} from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Reply } from "@/hooks/useInboxData";
import { useQueryClient } from "@tanstack/react-query";

interface ActionsSectionProps {
  reply: Reply;
  isEnriching: boolean;
  enrichmentFailed: boolean;
  hasBookingUrl: boolean;
  actionsDisabled: boolean;
  hubspotData: { dealId?: string; contactId?: string; portalId?: string } | null;
  isAdmin: boolean;
  markPropertyAsLive: {
    mutate: (propertyName: string) => void;
    isPending: boolean;
  };
  onHandleThis: () => void;
  onHandleThisTopProperty: () => void;
  onSendToSales: () => void;
  onSendToSalesTopProperty: () => void;
  onSkip: () => void;
  onReject: () => void;
  onBlocklist: () => void;
  onRefreshData: () => void;
}

export function ActionsSection({
  reply,
  isEnriching,
  enrichmentFailed,
  hasBookingUrl,
  actionsDisabled,
  hubspotData,
  isAdmin,
  markPropertyAsLive,
  onHandleThis,
  onHandleThisTopProperty,
  onSendToSales,
  onSendToSalesTopProperty,
  onSkip,
  onReject,
  onBlocklist,
  onRefreshData,
}: ActionsSectionProps) {
  const [isResending, setIsResending] = useState(false);
  const queryClient = useQueryClient();

  const handleMarkAutoresponder = async () => {
    try {
      const { data: { user } } = await supabase.auth.getUser();
      const { error } = await supabase
        .from("replies")
        .update({ status: "autoresponder" })
        .eq("id", reply.id);
      if (error) throw error;

      // Log the action
      const { data: profile } = await supabase
        .from("profiles")
        .select("organization_id")
        .eq("id", user?.id)
        .single();

      await supabase.from("action_logs").insert({
        reply_id: reply.id,
        action_type: "marked_autoresponder",
        performed_by: user?.id,
        organization_id: profile?.organization_id,
        additional_data: {
          previous_status: reply.status
        }
      });

      toast.success("Marked as autoresponder");
    } catch (error) {
      toast.error("Error updating status");
      console.error("Error marking as autoresponder:", error);
    }
  };

  const handleResendWebhook = async () => {
    setIsResending(true);
    try {
      const session = await supabase.auth.getSession();
      const { data, error } = await supabase.functions.invoke('resend-single-webhook', {
        body: { replyId: reply.id },
        headers: {
          Authorization: `Bearer ${session.data.session?.access_token}`,
        },
      });
      
      if (error) throw error;
      
      toast.success('Webhook resent successfully to Lead Flow');
      queryClient.invalidateQueries({ queryKey: ['replies'] });
    } catch (error) {
      console.error('Error resending webhook:', error);
      toast.error('Failed to resend webhook');
    } finally {
      setIsResending(false);
    }
  };

  // Check if reply is in a final/locked status
  if (['rejected', 'sent_to_sales', 'skipped', 'autoresponder'].includes(reply.status)) {
    return (
      <>
        <Card className="bg-muted/50 border-muted">
          <CardContent className="pt-6 pb-4">
            <div className="flex items-center justify-center gap-2 text-muted-foreground">
              <Check className="h-5 w-5" />
              <span className="text-sm font-medium">
                This lead has been {reply.status.replace('_', ' ')} and is locked
              </span>
            </div>
          </CardContent>
        </Card>

        <Separator />

        {/* Additional Actions */}
        <div className="flex flex-col sm:flex-row gap-2">
          <Button 
            type="button"
            variant="ghost" 
            onClick={onRefreshData}
            disabled={isEnriching}
            className="flex-1 h-9 text-xs sm:text-sm" 
            size="sm"
          >
            {isEnriching ? (
              <>
                <Loader2 className="mr-1.5 sm:mr-2 h-3.5 w-3.5 animate-spin" />
                <span className="truncate">Loading</span>
              </>
            ) : (
              <>
                <RefreshCw className="mr-1.5 sm:mr-2 h-3.5 w-3.5" />
                <span className="truncate">Refresh Data</span>
              </>
            )}
          </Button>
          <Button variant="ghost" className="flex-1 h-9 text-xs sm:text-sm" size="sm" asChild>
            <a href="https://app.instantly.ai/app/campaigns/all" target="_blank" rel="noopener noreferrer">
              <ExternalLink className="mr-1.5 sm:mr-2 h-3.5 w-3.5" />
              <span className="truncate">View in Instantly</span>
            </a>
          </Button>
        </div>
      </>
    );
  }

  return (
    <>
      <div className="space-y-3">
        {/* Enrichment Status Indicator */}
        {isEnriching && (
          <div className="flex items-center gap-2 p-3 bg-blue-50 dark:bg-blue-950/30 rounded-lg border border-blue-200 dark:border-blue-800">
            <Loader2 className="h-4 w-4 animate-spin text-blue-600" />
            <span className="text-sm text-blue-700 dark:text-blue-300">Loading property data...</span>
          </div>
        )}
        {!isEnriching && enrichmentFailed && !hasBookingUrl && (
          <div className="flex items-center gap-2 p-3 bg-amber-50 dark:bg-amber-950/30 rounded-lg border border-amber-200 dark:border-amber-800">
            <XCircle className="h-4 w-4 text-amber-600" />
            <span className="text-sm text-amber-700 dark:text-amber-300">
              Property data not found. Actions may fail if booking URL is missing.
            </span>
            <Button
              variant="ghost"
              size="sm"
              className="ml-auto h-7 text-xs"
              onClick={onRefreshData}
            >
              <RefreshCw className="h-3 w-3 mr-1" />
              Retry
            </Button>
          </div>
        )}
        
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 sm:gap-3">
          <Button 
            type="button"
            className="h-10 sm:h-11 text-xs sm:text-sm gradient-primary shadow-elegant border-0"
            onClick={(e) => {
              e.preventDefault();
              onHandleThis();
            }}
            disabled={!!hubspotData?.dealId || actionsDisabled}
          >
            {isEnriching ? (
              <Loader2 className="mr-1.5 sm:mr-2 h-3.5 w-3.5 sm:h-4 sm:w-4 animate-spin" />
            ) : (
              <CheckCircle2 className="mr-1.5 sm:mr-2 h-3.5 w-3.5 sm:h-4 sm:w-4" />
            )}
            <span className="truncate">{hubspotData?.dealId ? 'Already Handled' : 'Handle This Lead'}</span>
          </Button>
          
          <Button 
            type="button"
            className="h-10 sm:h-11 text-xs sm:text-sm bg-gradient-to-r from-amber-500 to-yellow-600 hover:from-amber-600 hover:to-yellow-700 text-white shadow-elegant border-0"
            onClick={(e) => {
              e.preventDefault();
              onHandleThisTopProperty();
            }}
            disabled={!!hubspotData?.dealId || actionsDisabled}
          >
            <Star className="mr-1.5 sm:mr-2 h-3.5 w-3.5 sm:h-4 sm:w-4 fill-current" />
            <span className="truncate">{hubspotData?.dealId ? 'Already Handled' : 'Handle Top Property'}</span>
          </Button>
          
          <Button 
            type="button"
            className="h-10 sm:h-11 text-xs sm:text-sm gradient-success shadow-elegant border-0 text-success-foreground"
            onClick={(e) => {
              e.preventDefault();
              onSendToSales();
            }}
            disabled={!!hubspotData?.dealId || actionsDisabled}
          >
            <UserPlus className="mr-1.5 sm:mr-2 h-3.5 w-3.5 sm:h-4 sm:w-4" />
            <span className="truncate">{hubspotData?.dealId ? 'Already Assigned' : 'Send Lead to Sales'}</span>
          </Button>

          <Button 
            type="button"
            className="h-10 sm:h-11 text-xs sm:text-sm bg-gradient-to-r from-amber-500 to-yellow-600 hover:from-amber-600 hover:to-yellow-700 text-white shadow-elegant border-0"
            onClick={(e) => {
              e.preventDefault();
              onSendToSalesTopProperty();
            }}
            disabled={!!hubspotData?.dealId || actionsDisabled}
          >
            <Star className="mr-1.5 sm:mr-2 h-3.5 w-3.5 sm:h-4 sm:w-4 fill-current" />
            <span className="truncate">{hubspotData?.dealId ? 'Already Assigned' : 'Send Top Property to Sales'}</span>
          </Button>
        
          <Button 
            type="button"
            variant="destructive"
            className="h-10 sm:h-11 text-xs sm:text-sm"
            onClick={(e) => {
              e.preventDefault();
              onReject();
            }}
          >
            <XCircle className="mr-1.5 sm:mr-2 h-3.5 w-3.5 sm:h-4 sm:w-4" />
            <span className="truncate">Reject Lead</span>
          </Button>
          
          <Button
            type="button"
            variant="outline"
            className="h-10 sm:h-11 text-xs sm:text-sm"
            onClick={(e) => {
              e.preventDefault();
              handleMarkAutoresponder();
            }}
          >
            <Ban className="mr-1.5 sm:mr-2 h-3.5 w-3.5 sm:h-4 sm:w-4" />
            <span className="truncate">Mark as Autoresponder</span>
          </Button>
          
          <Button 
            type="button"
            variant="outline"
            className="h-10 sm:h-11 text-xs sm:text-sm"
            onClick={(e) => {
              e.preventDefault();
              onSkip();
            }}
          >
            <XCircle className="mr-1.5 sm:mr-2 h-3.5 w-3.5 sm:h-4 sm:w-4" />
            <span className="truncate">Skip / Not Interested</span>
          </Button>
          
          {reply.instantly_data?.enriched?.property_name && (
            <Button 
              type="button"
              variant="outline"
              className="h-10 sm:h-11 text-xs sm:text-sm bg-green-50 hover:bg-green-100 border-green-200 text-green-700 hover:text-green-800"
              onClick={(e) => {
                e.preventDefault();
                markPropertyAsLive.mutate(reply.instantly_data!.enriched!.property_name);
              }}
              disabled={markPropertyAsLive.isPending}
            >
              {markPropertyAsLive.isPending ? (
                <Loader2 className="mr-1.5 sm:mr-2 h-3.5 w-3.5 sm:h-4 sm:w-4 animate-spin" />
              ) : (
                <Check className="mr-1.5 sm:mr-2 h-3.5 w-3.5 sm:h-4 sm:w-4" />
              )}
              <span className="truncate">Already on Aloha</span>
            </Button>
          )}
          
          {isAdmin && reply.status === 'sent_to_sales' && (
            <Button 
              type="button"
              variant="outline"
              className="h-10 sm:h-11 text-xs sm:text-sm bg-amber-50 hover:bg-amber-100 border-amber-200 text-amber-700 hover:text-amber-800"
              onClick={(e) => {
                e.preventDefault();
                handleResendWebhook();
              }}
              disabled={isResending}
            >
              {isResending ? (
                <Loader2 className="mr-1.5 sm:mr-2 h-3.5 w-3.5 sm:h-4 sm:w-4 animate-spin" />
              ) : (
                <Send className="mr-1.5 sm:mr-2 h-3.5 w-3.5 sm:h-4 sm:w-4" />
              )}
              <span className="truncate">Resend to Sales (Admin)</span>
            </Button>
          )}
          
          <Button
            type="button"
            variant="outline"
            className="h-10 sm:h-11 text-xs sm:text-sm text-destructive hover:text-destructive hover:bg-destructive/10 sm:col-span-2"
            onClick={(e) => {
              e.preventDefault();
              onBlocklist();
            }}
          >
            <Ban className="mr-1.5 sm:mr-2 h-3.5 w-3.5 sm:h-4 sm:w-4" />
            <span className="truncate">Add Lead to Blocklist</span>
          </Button>
        </div>
      </div>

      <Separator />

      {/* Additional Actions */}
      <div className="flex flex-col sm:flex-row gap-2">
        <Button 
          type="button"
          variant="ghost" 
          onClick={onRefreshData}
          disabled={isEnriching}
          className="flex-1 h-9 text-xs sm:text-sm" 
          size="sm"
        >
          {isEnriching ? (
            <>
              <Loader2 className="mr-1.5 sm:mr-2 h-3.5 w-3.5 animate-spin" />
              <span className="truncate">Loading</span>
            </>
          ) : (
            <>
              <RefreshCw className="mr-1.5 sm:mr-2 h-3.5 w-3.5" />
              <span className="truncate">Refresh Data</span>
            </>
          )}
        </Button>
        <Button variant="ghost" className="flex-1 h-9 text-xs sm:text-sm" size="sm" asChild>
          <a href="https://app.instantly.ai/app/campaigns/all" target="_blank" rel="noopener noreferrer">
            <ExternalLink className="mr-1.5 sm:mr-2 h-3.5 w-3.5" />
            <span className="truncate">View in Instantly</span>
          </a>
        </Button>
      </div>
    </>
  );
}
