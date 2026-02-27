import { useState, useEffect } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import PropertyInfo from "../PropertyInfo";
import { EditContactDialog } from "../EditContactDialog";
import { RejectPropertyDialog } from "../RejectPropertyDialog";
import { BlocklistDialog } from "../BlocklistDialog";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { useQuery } from "@tanstack/react-query";
import {
  ExternalLink,
  RefreshCw,
  CheckCircle,
  Send,
  SkipForward,
  XCircle,
  MessageCircle,
  UserX,
  Building2,
  Calendar,
  Loader2,
  UserCog,
} from "lucide-react";
import { formatDistanceToNow } from "date-fns";
import { Reply } from "@/hooks/useInboxData";

// Email allowed to use the "resend as" feature
const ALLOWED_RESEND_AS_EMAIL = 'm.tuszynski@alohacamp.com';

interface KanbanCardDialogProps {
  reply: Reply | null;
  open: boolean;
  onClose: () => void;
  onRefresh: () => void;
  onHandleThis: (replyId: string) => void;
  onHandleThisTopProperty: (replyId: string) => void;
  onSendToSales: (replyId: string) => void;
  onSkip: (replyId: string) => void;
  userId?: string;
  userEmail?: string;
  isAdmin?: boolean;
}

export const KanbanCardDialog = ({
  reply,
  open,
  onClose,
  onRefresh,
  onHandleThis,
  onHandleThisTopProperty,
  onSendToSales,
  onSkip,
  userId,
  userEmail,
  isAdmin = false,
}: KanbanCardDialogProps) => {
  const [enrichedReply, setEnrichedReply] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [isEnriching, setIsEnriching] = useState(false);
  const [notes, setNotes] = useState("");
  const [showEditContact, setShowEditContact] = useState(false);
  const [showRejectDialog, setShowRejectDialog] = useState(false);
  const [showBlocklistDialog, setShowBlocklistDialog] = useState(false);
  const [rejectLanguage, setRejectLanguage] = useState<"pl" | "de" | "es">("pl");
  const [translatedReply, setTranslatedReply] = useState<string>("");
  const [isTranslating, setIsTranslating] = useState(false);
  const [isResending, setIsResending] = useState(false);
  const [selectedAnalystId, setSelectedAnalystId] = useState<string>("original");

  // Check if current user can use "resend as" feature
  const canResendAs = userEmail === ALLOWED_RESEND_AS_EMAIL;

  // Fetch analysts for the dropdown (only if user can resend as)
  const { data: analysts = [] } = useQuery({
    queryKey: ['analysts-for-resend'],
    queryFn: async () => {
      // Get admin user IDs to exclude
      const { data: adminRoles } = await supabase
        .from('user_roles')
        .select('user_id')
        .eq('role', 'admin');
      
      const adminIds = adminRoles?.map(r => r.user_id) || [];

      // Get all non-admin profiles
      const { data: profiles, error } = await supabase
        .from('profiles')
        .select('id, full_name, email')
        .order('full_name');
      
      if (error) throw error;
      
      // Filter out admins
      return profiles?.filter(p => !adminIds.includes(p.id)) || [];
    },
    enabled: canResendAs && open,
  });

  // Auto-enrich reply data when opened
  const enrichReplyData = async (replyToEnrich: Reply) => {
    if (!replyToEnrich) return;
    
    setIsEnriching(true);
    
    try {
      const session = await supabase.auth.getSession();
      const { data, error } = await supabase.functions.invoke('enrich-reply-data', {
        body: { replyId: replyToEnrich.id },
        headers: {
          Authorization: `Bearer ${session.data.session?.access_token}`,
        },
      });

      if (error) {
        console.error('Enrichment error:', error);
        return;
      }

      if (data?.reply) {
        setEnrichedReply(data.reply);
        toast.success("Property data loaded");
      }
    } catch (error) {
      console.error('Error enriching reply:', error);
    } finally {
      setIsEnriching(false);
    }
  };

  useEffect(() => {
    if (reply) {
      setEnrichedReply(reply);
      setNotes(reply.notes || "");
      
      // Check if we already have enriched property data - if not, trigger enrichment
      if (!reply.instantly_data?.enriched) {
        enrichReplyData(reply);
      }
      
      // Check if we already have a stored translation
      if (reply.instantly_data?.translation) {
        setTranslatedReply(reply.instantly_data.translation);
        setIsTranslating(false);
      } else if (reply.body) {
        setTranslatedReply("");
        // Start translation in background without blocking dialog
        setTimeout(() => translateReply(reply), 0);
      } else {
        setIsTranslating(false);
      }
      
      // Mark as read
      if (!reply.is_read) {
        supabase
          .from("replies")
          .update({ is_read: true })
          .eq("id", reply.id)
          .then(() => onRefresh());
      }
    }
  }, [reply]);

  const translateReply = async (replyToTranslate: Reply) => {
    setIsTranslating(true);
    try {
      const session = await supabase.auth.getSession();
      const { data, error } = await supabase.functions.invoke("translate-to-english", {
        body: { text: replyToTranslate.body },
        headers: {
          Authorization: `Bearer ${session.data.session?.access_token}`,
        },
      });

      if (error) {
        console.error("Translation error:", error);
        setIsTranslating(false);
        return;
      }

      if (data?.translatedText) {
        setTranslatedReply(data.translatedText);
        
        // Store translation in the database
        const updatedInstantlyData = {
          ...replyToTranslate.instantly_data,
          translation: data.translatedText,
        };
        
        await supabase
          .from("replies")
          .update({ instantly_data: updatedInstantlyData })
          .eq("id", replyToTranslate.id);
      }
    } catch (error) {
      console.error("Translation error:", error);
    } finally {
      setIsTranslating(false);
    }
  };

  const handleRefresh = async () => {
    if (!reply) return;
    setLoading(true);
    try {
      const session = await supabase.auth.getSession();
      const { data, error } = await supabase.functions.invoke("enrich-reply-data", {
        body: { replyId: reply.id },
        headers: {
          Authorization: `Bearer ${session.data.session?.access_token}`,
        },
      });

      if (error) throw error;

      toast.success("Data refreshed");
      onRefresh();
    } catch (error) {
      console.error("Refresh error:", error);
      toast.error("Failed to refresh data");
    } finally {
      setLoading(false);
    }
  };

  const handleSaveNotes = async () => {
    if (!reply) return;
    try {
      const { error } = await supabase
        .from("replies")
        .update({ notes })
        .eq("id", reply.id);

      if (error) throw error;
      toast.success("Notes saved");
      onRefresh();
    } catch (error) {
      console.error("Error saving notes:", error);
      toast.error("Failed to save notes");
    }
  };

  const handleAutoresponder = async () => {
    if (!reply) return;
    try {
      await supabase
        .from("replies")
        .update({ status: "autoresponder" })
        .eq("id", reply.id);
      toast.success("Marked as autoresponder");
      onRefresh();
      onClose();
    } catch (error) {
      console.error("Error:", error);
      toast.error("Failed to update status");
    }
  };

  const handleAlreadyOnAloha = async () => {
    if (!reply) return;
    try {
      await supabase
        .from("replies")
        .update({ status: "done", notes: notes + "\n\n[Already on Aloha]" })
        .eq("id", reply.id);
      toast.success("Marked as already on Aloha");
      onRefresh();
      onClose();
    } catch (error) {
      console.error("Error:", error);
      toast.error("Failed to update status");
    }
  };

  if (!enrichedReply) return null;

  const propertyData = enrichedReply.instantly_data?.enriched;

  return (
    <>
      <Dialog open={open} onOpenChange={onClose}>
        <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span>{enrichedReply.lead_name || "Unknown Lead"}</span>
                <Badge variant={enrichedReply.is_read ? "secondary" : "default"}>
                  {enrichedReply.status}
                </Badge>
              </div>
              <div className="flex gap-2">
                <Button variant="ghost" size="icon" onClick={handleRefresh} disabled={loading}>
                  <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
                </Button>
                {enrichedReply.instantly_data?.instantly_lead_url && (
                  <Button variant="ghost" size="icon" asChild>
                    <a href={enrichedReply.instantly_data.instantly_lead_url} target="_blank" rel="noopener noreferrer">
                      <ExternalLink className="h-4 w-4" />
                    </a>
                  </Button>
                )}
              </div>
            </DialogTitle>
          </DialogHeader>

          <Tabs defaultValue="conversation" className="w-full">
            <TabsList className="grid w-full grid-cols-4">
              <TabsTrigger value="conversation">Conversation</TabsTrigger>
              <TabsTrigger value="property">Property</TabsTrigger>
              <TabsTrigger value="contact">Contact</TabsTrigger>
              <TabsTrigger value="notes">Notes</TabsTrigger>
            </TabsList>

            <TabsContent value="conversation" className="space-y-4">
              <div className="space-y-4">
                <div className="flex items-center gap-2 text-sm text-muted-foreground">
                  <Calendar className="h-4 w-4" />
                  <span>
                    {formatDistanceToNow(new Date(enrichedReply.email_timestamp || enrichedReply.created_at), {
                      addSuffix: true,
                    })}
                  </span>
                </div>
                <h3 className="font-semibold">{enrichedReply.subject}</h3>
                
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <div className="text-xs font-medium text-muted-foreground mb-1.5">Original</div>
                    <div className="p-4 bg-muted rounded-lg whitespace-pre-wrap text-sm h-[400px] overflow-y-auto">{enrichedReply.body}</div>
                  </div>
                  
                  <div>
                    <div className="text-xs font-medium text-muted-foreground mb-1.5 flex items-center gap-2">
                      English Translation
                      {isTranslating && <Loader2 className="h-3 w-3 animate-spin" />}
                    </div>
                    {isTranslating ? (
                      <div className="p-4 bg-muted/50 rounded-lg h-[400px] space-y-2">
                        <Skeleton className="h-4 w-full" />
                        <Skeleton className="h-4 w-full" />
                        <Skeleton className="h-4 w-3/4" />
                        <Skeleton className="h-4 w-full" />
                        <Skeleton className="h-4 w-5/6" />
                        <Skeleton className="h-4 w-full" />
                        <Skeleton className="h-4 w-2/3" />
                      </div>
                    ) : translatedReply ? (
                      <div className="p-4 bg-muted/50 rounded-lg whitespace-pre-wrap text-sm h-[400px] overflow-y-auto">{translatedReply}</div>
                    ) : (
                      <div className="p-4 bg-muted/50 rounded-lg text-sm text-muted-foreground italic h-[400px] flex items-center justify-center">
                        No translation available
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </TabsContent>

            <TabsContent value="property">
              {isEnriching ? (
                <div className="flex items-center justify-center py-12">
                  <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
                  <span className="ml-2 text-muted-foreground">Loading property data...</span>
                </div>
              ) : propertyData ? (
                <PropertyInfo enrichedData={propertyData} />
              ) : (
                <p className="text-center text-muted-foreground py-8">No property data available</p>
              )}
            </TabsContent>

            <TabsContent value="contact" className="space-y-4">
              <div className="space-y-2">
                <div className="flex items-center gap-2">
                  <Building2 className="h-4 w-4 text-muted-foreground" />
                  <span className="font-medium">{enrichedReply.lead_name}</span>
                </div>
                <div className="text-sm text-muted-foreground">{enrichedReply.lead_email}</div>
                {enrichedReply.company_name && (
                  <div className="text-sm text-muted-foreground">Company: {enrichedReply.company_name}</div>
                )}
                {enrichedReply.campaign_name && (
                  <div className="text-sm text-muted-foreground">Campaign: {enrichedReply.campaign_name}</div>
                )}
              </div>
              <Button variant="outline" onClick={() => setShowEditContact(true)}>
                Edit Contact Info
              </Button>
            </TabsContent>

            <TabsContent value="notes" className="space-y-4">
              <Textarea
                placeholder="Add internal notes..."
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                rows={6}
              />
              <Button onClick={handleSaveNotes}>Save Notes</Button>
            </TabsContent>
          </Tabs>

          {/* Action Buttons */}
          <div className="flex flex-wrap gap-2 pt-4 border-t">
            <Button onClick={() => { onHandleThis(enrichedReply.id); }} className="bg-green-600 hover:bg-green-700">
              <CheckCircle className="h-4 w-4 mr-2" />
              Handle This
            </Button>
            <Button onClick={() => { onSendToSales(enrichedReply.id); onClose(); }} className="bg-blue-600 hover:bg-blue-700">
              <Send className="h-4 w-4 mr-2" />
              Send to Sales
            </Button>
            {/* Send Webhook Now button for assigned replies that missed webhook */}
            {isAdmin && enrichedReply.status === 'assigned' && (
              <Button 
                onClick={async () => {
                  setIsResending(true);
                  try {
                    const session = await supabase.auth.getSession();
                    const { data, error } = await supabase.functions.invoke('resend-single-webhook', {
                      body: { 
                        replyId: enrichedReply.id,
                        actionType: 'handle_this'
                      },
                      headers: {
                        Authorization: `Bearer ${session.data.session?.access_token}`,
                      },
                    });
                    
                    if (error) throw error;
                    toast.success('Webhook sent successfully');
                    onRefresh();
                  } catch (error) {
                    console.error('Error sending webhook:', error);
                    toast.error('Failed to send webhook');
                  } finally {
                    setIsResending(false);
                  }
                }} 
                disabled={isResending}
                className="bg-purple-600 hover:bg-purple-700"
              >
                {isResending ? (
                  <>
                    <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                    Sending...
                  </>
                ) : (
                  <>
                    <Send className="h-4 w-4 mr-2" />
                    Send Webhook Now (Admin)
                  </>
                )}
              </Button>
            )}
            {/* Resend button for sent_to_sales replies */}
            {isAdmin && enrichedReply.status === 'sent_to_sales' && (
              <div className="flex items-center gap-2">
                {canResendAs && (
                  <Select value={selectedAnalystId} onValueChange={setSelectedAnalystId}>
                    <SelectTrigger className="w-[180px]">
                      <UserCog className="h-4 w-4 mr-2" />
                      <SelectValue placeholder="Original analyst" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="original">Original analyst</SelectItem>
                      {analysts.map((analyst) => (
                        <SelectItem key={analyst.id} value={analyst.id}>
                          {analyst.full_name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
                <Button 
                  onClick={async () => {
                    setIsResending(true);
                    try {
                      const session = await supabase.auth.getSession();
                      const body: { replyId: string; overrideAnalystId?: string } = { 
                        replyId: enrichedReply.id 
                      };
                      
                      // Only add override if not "original" and user is allowed
                      if (canResendAs && selectedAnalystId !== "original") {
                        body.overrideAnalystId = selectedAnalystId;
                      }
                      
                      const { data, error } = await supabase.functions.invoke('resend-single-webhook', {
                        body,
                        headers: {
                          Authorization: `Bearer ${session.data.session?.access_token}`,
                        },
                      });
                      
                      if (error) throw error;
                      
                      const analystName = data?.overrideAnalyst?.name;
                      toast.success(analystName 
                        ? `Webhook resent as ${analystName}` 
                        : 'Webhook resent successfully');
                      onRefresh();
                    } catch (error) {
                      console.error('Error resending webhook:', error);
                      toast.error('Failed to resend webhook');
                    } finally {
                      setIsResending(false);
                    }
                  }} 
                  disabled={isResending}
                  className="bg-amber-600 hover:bg-amber-700"
                >
                  {isResending ? (
                    <>
                      <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                      Resending...
                    </>
                  ) : (
                    <>
                      <Send className="h-4 w-4 mr-2" />
                      Resend to Sales (Admin)
                    </>
                  )}
                </Button>
              </div>
            )}
            <Button variant="outline" onClick={() => { onSkip(enrichedReply.id); onClose(); }}>
              <SkipForward className="h-4 w-4 mr-2" />
              Skip
            </Button>
            <Button variant="destructive" onClick={() => setShowRejectDialog(true)}>
              <XCircle className="h-4 w-4 mr-2" />
              Reject
            </Button>
            <Button variant="outline" onClick={handleAutoresponder} className="border-yellow-600 text-yellow-600 hover:bg-yellow-50">
              <MessageCircle className="h-4 w-4 mr-2" />
              Autoresponder
            </Button>
            <Button variant="outline" onClick={handleAlreadyOnAloha} className="border-purple-600 text-purple-600 hover:bg-purple-50">
              <Building2 className="h-4 w-4 mr-2" />
              Already on Aloha
            </Button>
            <Button variant="outline" onClick={() => setShowBlocklistDialog(true)} className="border-red-900 text-red-900 hover:bg-red-50">
              <UserX className="h-4 w-4 mr-2" />
              Blocklist
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <EditContactDialog
        open={showEditContact}
        onOpenChange={setShowEditContact}
        replyId={enrichedReply.id}
        currentName={enrichedReply.lead_name || ""}
        currentPhone={propertyData?.phone || ""}
        onSaved={onRefresh}
      />

      <RejectPropertyDialog
        open={showRejectDialog}
        onOpenChange={setShowRejectDialog}
        reply={{
          id: enrichedReply.id,
          lead_email: enrichedReply.lead_email,
          lead_name: enrichedReply.lead_name,
          subject: enrichedReply.subject,
          instantly_data: enrichedReply.instantly_data,
        }}
        language={rejectLanguage}
        onLanguageChange={setRejectLanguage}
      />

      {showBlocklistDialog && (
        <BlocklistDialog
          email={enrichedReply.lead_email}
          replyId={enrichedReply.id}
          onClose={() => {
            setShowBlocklistDialog(false);
            onRefresh();
          }}
        />
      )}
    </>
  );
};
