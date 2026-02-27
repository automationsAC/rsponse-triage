import { useState, useEffect } from "react";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { 
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { 
  User, 
  Building2, 
  Mail, 
  Calendar,
  ExternalLink,
  CheckCircle2,
  UserPlus,
  XCircle,
  Loader2,
  RefreshCw,
  Ban,
  Eye,
  Edit,
  MessageCircle,
  Check,
  Star,
  Send,
  Languages
} from "lucide-react";
import { formatDistanceToNow } from "date-fns";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import PropertyInfo from "./PropertyInfo";
import { PropertyLinkCard } from "./PropertyLinkCard";
import { RejectPropertyDialog } from "./RejectPropertyDialog";
import { EditContactDialog } from "./EditContactDialog";
import { BlocklistDialog } from "./BlocklistDialog";
import { ContactInfoSection } from "./reply-detail/ContactInfoSection";
import { PropertyInfoSection } from "./reply-detail/PropertyInfoSection";
import { ActionsSection } from "./reply-detail/ActionsSection";
import { CrushedCatAnimation } from "./CrushedCatAnimation";
import { capitalizeName } from "@/lib/utils";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ACTION_TYPES } from "@/lib/actionTypes";
import { Reply } from "@/hooks/useInboxData";

interface ReplyDetailPanelProps {
  reply: Reply | null;
  onHandleThis: () => void;
  onHandleThisTopProperty: () => void;
  onSendToSales: () => void;
  onSendToSalesTopProperty: () => void;
  onSkip: () => void;
  isAdmin?: boolean;
  unhandledCount?: number;
}

export function ReplyDetailPanel({
  reply,
  onHandleThis,
  onHandleThisTopProperty,
  onSendToSales,
  onSendToSalesTopProperty,
  onSkip,
  isAdmin = false,
  unhandledCount = 0,
}: ReplyDetailPanelProps) {
  const [notes, setNotes] = useState("");
  const [isEnriching, setIsEnriching] = useState(false);
  const [enrichedReply, setEnrichedReply] = useState(reply);
  const [isRejectDialogOpen, setIsRejectDialogOpen] = useState(false);
  const [selectedLanguage, setSelectedLanguage] = useState<"pl" | "de" | "es">("pl");
  const [hubspotData, setHubspotData] = useState<{ dealId?: string; contactId?: string; portalId?: string } | null>(null);
  const [translatedReply, setTranslatedReply] = useState<string>("");
  const [isTranslating, setIsTranslating] = useState(false);
  const [isEditContactOpen, setIsEditContactOpen] = useState(false);
  const [showBlocklistDialog, setShowBlocklistDialog] = useState(false);
  const [conversationHistory, setConversationHistory] = useState<Reply[]>([]);
  const [isSyncingLeads, setIsSyncingLeads] = useState(false);
  const [needsCampaignSync, setNeedsCampaignSync] = useState(false);
  const [isInitialLoading, setIsInitialLoading] = useState(false);
  const [linkedPropertyPhotos, setLinkedPropertyPhotos] = useState<string[]>([]);
  const [isResending, setIsResending] = useState(false);
  const [enrichmentFailed, setEnrichmentFailed] = useState(false);
  
  const queryClient = useQueryClient();
  
  // Check if booking URL is available (needed for webhook to work)
  const hasBookingUrl = !!(
    enrichedReply?.instantly_data?.enriched?.booking_url ||
    enrichedReply?.instantly_data?.enriched?.booking_id
  );
  
  // Determine if actions should be disabled
  const actionsDisabled = isEnriching || (enrichmentFailed && !hasBookingUrl);
  
  const markPropertyAsLive = useMutation({
    mutationFn: async (propertyName: string) => {
      // Update property status
      const { error: propertyError } = await supabase
        .from("Properties")
        .update({ is_live_on_alohacamp: true })
        .eq("Property Name", propertyName);
      
      if (propertyError) throw propertyError;
      
      // Update reply status to "skipped"
      const { error: replyError } = await supabase
        .from("replies")
        .update({ status: "skipped" })
        .eq("id", enrichedReply.id);
      
      if (replyError) throw replyError;
      
      // Log the action
      const { data: { user } } = await supabase.auth.getUser();
      if (user) {
        const { data: profile } = await supabase
          .from("profiles")
          .select("organization_id")
          .eq("id", user.id)
          .single();

        await supabase.from("action_logs").insert({
          reply_id: enrichedReply.id,
          action_type: ACTION_TYPES.ALREADY_ON_ALOHA,
          performed_by: user.id,
          organization_id: profile?.organization_id,
          additional_data: {
            property_name: propertyName,
            previous_status: enrichedReply.status
          }
        });
      }
      
      return propertyName;
    },
    onSuccess: (propertyName) => {
      queryClient.invalidateQueries({ queryKey: ["property-status"] });
      toast.success(`"${propertyName}" marked as Already on Aloha`);
      onSkip(); // Move to next reply
    },
    onError: (error) => {
      toast.error("Failed to mark property");
      console.error("Error marking property:", error);
      console.error("Error marking property:", error);
    },
  });

  // Helper to get display name - priority: corrected > extracted > from_address_json > lead_name > "Not Available"
  const getDisplayName = () => {
    if (enrichedReply.corrected_contact_name) return capitalizeName(enrichedReply.corrected_contact_name);
    if (enrichedReply.extracted_contact_name) return capitalizeName(enrichedReply.extracted_contact_name);
    if (enrichedReply.instantly_data?.from_address_json?.[0]?.name) {
      const senderName = enrichedReply.instantly_data.from_address_json[0].name;
      // Don't use sender name if it's just an email address
      if (senderName && !senderName.includes('@')) {
        return capitalizeName(senderName);
      }
    }
    // Use lead_name if it's not an email address
    if (enrichedReply.lead_name && !enrichedReply.lead_name.includes('@')) {
      return capitalizeName(enrichedReply.lead_name);
    }
    return 'Not Available';
  };

  // Helper to get display phone
  const getDisplayPhone = () => {
    if (enrichedReply.corrected_contact_phone) return enrichedReply.corrected_contact_phone;
    if (enrichedReply.instantly_data?.enriched?.phone) return enrichedReply.instantly_data.enriched.phone;
    return 'Not available';
  };

  // Helper function to check if a value is a valid date string
  const isValidDate = (dateString: string | null | undefined): boolean => {
    if (!dateString) return false;
    const date = new Date(dateString);
    return !isNaN(date.getTime());
  };

  // Parse email to separate reply from original message
  const parseEmailBody = (body?: string) => {
    // Guard against undefined body (can happen when body is not fetched yet)
    if (!body) {
      return { reply: '', original: '' };
    }
    
    // Common patterns that indicate the start of quoted/forwarded content
    const patterns = [
      /^(W dniu|On|Le|Am|El|Den|Il giorno)\s+\d{4}-\d{2}-\d{2}/im, // Date line "W dniu 2025-10-03..."
      /\n(W dniu|On|Le|Am|El|Den|Il giorno)\s+\d{4}-\d{2}-\d{2}/im,
      /\n[-]{3,}\s*Original Message\s*[-]{3,}/i,
      /\n[-]{3,}\s*Forwarded message\s*[-]{3,}/i,
      /napisał\(a\):/i, // Polish "napisał(a):"
      /wrote:/i,
      /schrieb:/i,
    ];

    let replyText = body;
    let originalText = '';
    let splitIndex = -1;

    // Find where the quoted content starts
    for (const pattern of patterns) {
      const match = body.match(pattern);
      if (match && match.index !== undefined) {
        splitIndex = match.index;
        break;
      }
    }

    // Handle both top-posting and bottom-posting
    if (splitIndex === 0) {
      // Quote starts at the beginning - reply must be at the bottom
      // Find the end of the quoted content (look for the actual reply after quotes)
      const lines = body.split('\n');
      let quoteEndIndex = -1;
      
      // Find where quote markers (>) end or where substantive content resumes
      for (let i = lines.length - 1; i >= 0; i--) {
        const line = lines[i].trim();
        // Skip empty lines and lines that are clearly part of the quoted content
        if (line && 
            !line.startsWith('>') && 
            !line.match(/^Links:/i) &&
            !line.match(/^\[\d+\]/) &&
            !line.match(/^[-]+$/) &&
            !line.match(/kliknij tutaj/i) &&
            !line.match(/informujemy/i) &&
            line.length > 3) {
          quoteEndIndex = i;
          break;
        }
      }
      
      if (quoteEndIndex > 0) {
        // Everything from quoteEndIndex to end is the reply
        replyText = lines.slice(quoteEndIndex).join('\n').trim();
        originalText = lines.slice(0, quoteEndIndex).join('\n').trim();
      }
    } else if (splitIndex > 0) {
      // Normal top-posting - reply before quoted content
      replyText = body.substring(0, splitIndex).trim();
      originalText = body.substring(splitIndex).trim();
    }

    // Clean up email artifacts
    const cleanText = (text: string) => {
      return text
        .replace(/^>\s*/gm, '') // Remove quote markers at start of lines
        .replace(/^\*\s*/gm, '') // Remove bullet points
        .replace(/\[image:.*?\]/gi, '') // Remove [image: ...] tags
        .replace(/Links:\s*[-]+\s*(\[\d+\].*?\n)*/gi, '') // Remove Links section
        .replace(/\[\d+\]\s+https?:\/\/[^\s]+/gi, '') // Remove numbered links
        .replace(/Kliknij tutaj.*?aby przestać otrzymywać wiadomości\./gi, '') // Remove unsubscribe text
        .replace(/Informujemy, że.*?można znaleźć tutaj\./gi, '') // Remove privacy notice
        .replace(/mobile:\s*\+?\d+[\s\d]+/gi, '') // Remove mobile numbers
        .replace(/\n{3,}/g, '\n\n') // Normalize multiple line breaks
        .trim();
    };

    return {
      reply: cleanText(replyText),
      original: cleanText(originalText)
    };
  };

  // Fetch linked property photos when property_id exists
  useEffect(() => {
    const fetchPropertyPhotos = async () => {
      if (reply?.property_id) {
        const { data } = await supabase
          .from('Properties')
          .select('"Photo URL 1", "Photo URL 2", "Photo URL 3"')
          .eq('Property UUID', reply.property_id)
          .maybeSingle();
        
        if (data) {
          const photos = [
            (data as any)['Photo URL 1'],
            (data as any)['Photo URL 2'],
            (data as any)['Photo URL 3']
          ].filter(Boolean);
          setLinkedPropertyPhotos(photos);
        }
      } else {
        setLinkedPropertyPhotos([]);
      }
    };
    
    fetchPropertyPhotos();
  }, [reply?.property_id]);

  useEffect(() => {
    setEnrichedReply(reply);
    setHubspotData(null);
    
    if (reply) {
      setIsInitialLoading(true);
      
      // Load conversation history
      loadConversationHistory().finally(() => setIsInitialLoading(false));
      
      // Check if we already have a stored translation (load from cache only, don't auto-translate)
      if (reply.instantly_data?.translation) {
        setTranslatedReply(reply.instantly_data.translation);
      } else {
        // Don't auto-translate - user will click button if needed
        setTranslatedReply("");
      }
      setIsTranslating(false);
      
      // Check if name already extracted (OPTIMIZED: Skip if already done)
      if (!reply.extracted_contact_name && !reply.corrected_contact_name && reply.body) {
        extractContactName();
      }
      
      // Check if reply already has enriched data (OPTIMIZED: Skip enrichment if data exists)
      if (reply.instantly_data?.enriched) {
        setIsEnriching(false);
      } else {
        enrichReplyData();
      }
      
      // Only load HubSpot data if not already loaded
      if (!hubspotData) {
        loadHubSpotData();
      }
    }
  }, [reply?.id]);

  const translateReply = async () => {
    if (!reply) return;
    
    setIsTranslating(true);
    
    try {
      // Fetch body on-demand if not already loaded
      let bodyText = reply.body;
      if (!bodyText) {
        const { data: replyData, error: fetchError } = await supabase
          .from('replies')
          .select('body')
          .eq('id', reply.id)
          .single();
        
        if (fetchError || !replyData?.body) {
          console.error('Failed to fetch body:', fetchError);
          toast.error('Failed to load email content');
          return;
        }
        bodyText = replyData.body;
      }
      
      const { reply: replyText } = parseEmailBody(bodyText);
      
      // Skip translation if text is too short
      if (replyText.length < 10) {
        toast.info('Text too short to translate');
        return;
      }

      const session = await supabase.auth.getSession();
      const { data, error } = await supabase.functions.invoke('translate-to-english', {
        body: { text: replyText },
        headers: {
          Authorization: `Bearer ${session.data.session?.access_token}`,
        },
      });

      if (error) {
        console.error('Translation error:', error);
        toast.error('Translation failed');
        return;
      }

      if (data?.translatedText) {
        setTranslatedReply(data.translatedText);
        
        // Store translation in the database to avoid re-translating
        const updatedInstantlyData = {
          ...reply.instantly_data,
          translation: data.translatedText
        };
        
        const { error: updateError } = await supabase
          .from('replies')
          .update({ instantly_data: updatedInstantlyData })
          .eq('id', reply.id);
        
        if (updateError) {
          console.error('Error storing translation:', updateError);
        }
      }
    } catch (error) {
      console.error('Error translating reply:', error);
      toast.error('Translation failed');
    } finally {
      setIsTranslating(false);
    }
  };

  const extractContactName = async () => {
    if (!reply) return;
    
    try {
      // Parse email body to separate reply from quoted original message
      const { reply: replyText } = parseEmailBody(reply.body);
      
      // Only extract from the actual reply, not from quoted AlohaCamp message
      const session = await supabase.auth.getSession();
      const { data, error } = await supabase.functions.invoke('extract-contact-info', {
        body: { emailBody: replyText },
        headers: {
          Authorization: `Bearer ${session.data.session?.access_token}`,
        },
      });

      if (error) {
        console.error('Error extracting contact name:', error);
        return;
      }

      // Validate extracted name - reject if contains "AlohaCamp" (from our original message)
      if (data?.full_name && data.confidence !== 'low') {
        if (data.full_name.includes('AlohaCamp')) {
          return;
        }
        
        // Update the database with extracted name
        const { error: updateError } = await supabase
          .from('replies')
          .update({ extracted_contact_name: data.full_name })
          .eq('id', reply.id);
        
        if (updateError) {
          console.error('Error storing extracted name:', updateError);
        } else {
          // Update local state
          setEnrichedReply(prev => prev ? { ...prev, extracted_contact_name: data.full_name } : null);
        }
      }
    } catch (error) {
      console.error('Error extracting name:', error);
    }
  };

  const loadConversationHistory = async () => {
    if (!reply) return;
    
    try {
      // Fetch messages based on thread_id first, fallback to lead_email
      let query = supabase
        .from('replies')
        .select('*');
      
      if (reply.thread_id) {
        // Use thread_id for more accurate thread grouping
        query = query.eq('thread_id', reply.thread_id);
      } else {
        // Fallback to lead_email matching
        query = query.eq('lead_email', reply.lead_email);
      }
      
      const { data, error } = await query.order('email_timestamp', { ascending: true });
      
      if (error) throw error;
      
      setConversationHistory((data as any) || []);
    } catch (error) {
      console.error('Error loading conversation history:', error);
    }
  };

  const loadHubSpotData = async () => {
    if (!reply) return;
    
    // Fetch assignment data to get HubSpot IDs
    const { data: assignment } = await supabase
      .from('assignments')
      .select('hubspot_deal_id, hubspot_contact_id')
      .eq('reply_id', reply.id)
      .maybeSingle();

    if (assignment?.hubspot_deal_id) {
      // Get portal ID from organization
      const { data: { user } } = await supabase.auth.getUser();
      const { data: profile } = await supabase
        .from('profiles')
        .select('organization_id')
        .eq('id', user?.id)
        .single();

      if (profile) {
        const { data: org } = await supabase
          .rpc('get_organization_safe_data', { _org_id: profile.organization_id });

        setHubspotData({
          dealId: assignment.hubspot_deal_id,
          contactId: assignment.hubspot_contact_id,
          portalId: org?.[0]?.hubspot_portal_id
        });
      }
    }
  };

  const enrichReplyData = async () => {
    if (!reply) return;
    
    setIsEnriching(true);
    setNeedsCampaignSync(false);
    setEnrichmentFailed(false);
    try {
      const session = await supabase.auth.getSession();
      const { data, error } = await supabase.functions.invoke('enrich-reply-data', {
        body: { replyId: reply.id },
        headers: {
          Authorization: `Bearer ${session.data.session?.access_token}`,
        },
      });

      if (error) {
        console.error('Enrichment error:', error);
        setEnrichedReply(reply);
        setNeedsCampaignSync(false);
        setEnrichmentFailed(true);
        return;
      }

      if (data?.needsSync) {
        setNeedsCampaignSync(true);
        setEnrichedReply(data.reply || reply);
        return;
      }

      if (data?.propertyData) {
        setEnrichedReply(data.reply);
        setNeedsCampaignSync(false);
        setEnrichmentFailed(false);
        toast.success("Property data loaded");
      } else {
        setEnrichedReply(reply);
        setNeedsCampaignSync(false);
        // Mark enrichment as failed if no booking URL available
        const hasUrl = data?.reply?.instantly_data?.enriched?.booking_url || 
                       data?.reply?.instantly_data?.enriched?.booking_id;
        setEnrichmentFailed(!hasUrl);
        // Show info toast if there's a message explaining why no data
        if (data?.message) {
          toast.info(data.message);
        }
      }
    } catch (error) {
      console.error('Error enriching reply:', error);
      // Don't show error toast, just set enrichedReply to current reply without property data
      setEnrichedReply(reply);
      setEnrichmentFailed(true);
    } finally {
      setIsEnriching(false);
    }
  };
  
  const syncCampaignLeads = async () => {
    setIsSyncingLeads(true);
    try {
      const session = await supabase.auth.getSession();
      toast.promise(
        supabase.functions.invoke('sync-campaign-leads', {
          headers: {
            Authorization: `Bearer ${session.data.session?.access_token}`,
          },
        }),
        {
          loading: 'Syncing campaign leads...',
          success: (result) => {
            // Re-enrich after sync
            enrichReplyData();
            return result.data?.message || 'Campaign leads synced successfully';
          },
          error: 'Failed to sync campaign leads'
        }
      );
    } catch (_error) {
      // Error handled by toast.promise
    } finally {
      setIsSyncingLeads(false);
    }
  };

  if (!enrichedReply) {
    return <CrushedCatAnimation unhandledCount={unhandledCount} />;
  }

  if (isInitialLoading) {
    return (
      <ScrollArea className="h-full">
        <div className="p-3 sm:p-4 md:p-6 space-y-4">
          <Card className="border-l-4 border-l-primary shadow-elegant">
            <CardHeader className="pb-3 sm:pb-4">
              <Skeleton className="h-6 w-3/4 mb-2" />
              <Skeleton className="h-4 w-1/2" />
            </CardHeader>
            <CardContent>
              <div className="space-y-3">
                <Skeleton className="h-4 w-full" />
                <Skeleton className="h-4 w-5/6" />
                <Skeleton className="h-4 w-4/5" />
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <Skeleton className="h-5 w-1/3" />
            </CardHeader>
            <CardContent>
              <Skeleton className="h-32 w-full" />
            </CardContent>
          </Card>
          <div className="flex items-center justify-center gap-2 text-muted-foreground py-4">
            <Loader2 className="h-5 w-5 animate-spin" />
            <span>Loading conversation details...</span>
          </div>
        </div>
      </ScrollArea>
    );
  }

  const { reply: replyText, original: originalText } = parseEmailBody(enrichedReply.body);
  
  // Parse rejection data from notes if status is rejected
  let rejectionData = null;
  if (enrichedReply.status === 'rejected' && enrichedReply.notes) {
    try {
      rejectionData = JSON.parse(enrichedReply.notes);
    } catch (e) {
      // If notes is not JSON, ignore
    }
  }

  return (
    <ScrollArea className="h-full">
      <div className="space-y-4 p-3 sm:p-4 md:p-6">
        {/* Campaign Leads Warning Banner */}
        {needsCampaignSync && (
          <Card className="border-orange-500 bg-orange-50 dark:bg-orange-950/20">
            <CardContent className="p-4">
              <div className="flex items-start gap-3">
                <div className="shrink-0 mt-0.5">
                  <RefreshCw className="h-5 w-5 text-orange-600 dark:text-orange-400" />
                </div>
                <div className="flex-1 space-y-2">
                  <h3 className="font-semibold text-orange-900 dark:text-orange-100">
                    Property Data Unavailable
                  </h3>
                  <p className="text-sm text-orange-800 dark:text-orange-200">
                    Campaign leads have not been synced yet. Property information cannot be loaded without syncing campaign leads first.
                  </p>
                  <div className="flex gap-2 mt-3">
                    <Button
                      onClick={syncCampaignLeads}
                      disabled={isSyncingLeads}
                      size="sm"
                      className="gap-2"
                    >
                      {isSyncingLeads ? (
                        <>
                          <Loader2 className="h-4 w-4 animate-spin" />
                          Syncing...
                        </>
                      ) : (
                        <>
                          <RefreshCw className="h-4 w-4" />
                          Sync Campaign Leads
                        </>
                      )}
                    </Button>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
        )}
        
        {/* Property Link Card */}
        {enrichedReply.property_id && (
          <PropertyLinkCard propertyId={enrichedReply.property_id} />
        )}
        
        {/* Lead Info Header */}
        <Card className="border-l-4 border-l-primary shadow-elegant">
          <CardHeader className="pb-3 sm:pb-4 px-3 sm:px-4 md:px-6">
            <div className="space-y-2 sm:space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div className="flex-1 min-w-0">
                  <h2 className="text-base sm:text-lg font-semibold mb-1">
                    Conversation with {capitalizeName(enrichedReply.lead_name)}
                  </h2>
                  
                  {(() => {
                    const originalEmail = enrichedReply.instantly_data?.lead || enrichedReply.lead_email;
                    const replyEmail = enrichedReply.lead_email;
                    const emailsDiffer = originalEmail !== replyEmail;
                    
                    return emailsDiffer ? (
                      <div className="space-y-1">
                        <div className="flex items-center gap-2 text-xs">
                          <Mail className="h-3.5 w-3.5 text-muted-foreground" />
                          <span className="text-muted-foreground">Reply from:</span>
                          <span className="font-medium truncate">{replyEmail}</span>
                        </div>
                        <div className="flex items-center gap-2 text-xs">
                          <Mail className="h-3.5 w-3.5 text-blue-500" />
                          <span className="text-muted-foreground">Contacted:</span>
                          <span className="font-medium truncate text-blue-600 dark:text-blue-400">{originalEmail}</span>
                        </div>
                      </div>
                    ) : (
                      <div className="flex items-center gap-2 text-xs text-muted-foreground">
                        <Mail className="h-3.5 w-3.5" />
                        <span className="truncate">{enrichedReply.lead_email}</span>
                      </div>
                    );
                  })()}
                  
                  {enrichedReply.thread_id && (
                    <div className="flex items-center gap-2 text-xs text-muted-foreground mt-1">
                      <MessageCircle className="h-3.5 w-3.5" />
                      <span className="truncate">Thread ID: {enrichedReply.thread_id.substring(0, 12)}...</span>
                    </div>
                  )}
                </div>
                <Badge variant="outline" className="shrink-0 text-xs flex items-center gap-1">
                  <MessageCircle className="h-3 w-3" />
                  {conversationHistory.length || 1} message{conversationHistory.length !== 1 ? 's' : ''}
                </Badge>
              </div>
              
              {enrichedReply.company_name && (
                <div className="flex items-center gap-2 text-xs sm:text-sm">
                  <Building2 className="h-3.5 w-3.5 sm:h-4 sm:w-4 text-muted-foreground shrink-0" />
                  <span className="truncate">{enrichedReply.company_name}</span>
                </div>
              )}
            </div>
          </CardHeader>

          {/* Contact Information */}
          <ContactInfoSection
            reply={enrichedReply}
            onEditContact={() => setIsEditContactOpen(true)}
          />

          <EditContactDialog
            replyId={enrichedReply.id}
            currentName={getDisplayName()}
            currentPhone={getDisplayPhone()}
            open={isEditContactOpen}
            onOpenChange={setIsEditContactOpen}
            onSaved={() => {
              // Refresh the reply data to get updated info
              enrichReplyData();
            }}
          />

          {/* WhatsApp-Style Conversation View */}
          <CardContent className="pb-3 sm:pb-4 px-3 sm:px-4 md:px-6">
            <div className="space-y-4">
              {conversationHistory.map((message) => {
                const isCurrentMessage = message.id === enrichedReply.id;
                const { reply: messageReplyText } = parseEmailBody(message.body);
                const messageTranslation = message.instantly_data?.translation || '';
                
                return (
                  <div 
                    key={message.id} 
                    className={`relative ${isCurrentMessage ? 'ring-2 ring-primary/50 rounded-lg p-3 bg-primary/5' : ''}`}
                  >
                    {isCurrentMessage && (
                      <div className="absolute -left-2 top-1/2 -translate-y-1/2">
                        <div className="w-1 h-8 bg-primary rounded-full" />
                      </div>
                    )}
                    
                    {/* Message Header */}
                    <div className="flex items-center justify-between mb-2">
                      <div className="flex items-center gap-2">
                        <Badge variant={
                          message.status === 'rejected' ? 'destructive' :
                          message.status === 'autoresponder' ? 'secondary' :
                          message.status === 'done' ? 'default' : 'outline'
                        } className="text-xs">
                          {message.status}
                        </Badge>
                        {message.campaign_name && (
                          <span className="text-xs text-muted-foreground">
                            {message.campaign_name}
                          </span>
                        )}
                      </div>
                      <span className="text-xs text-muted-foreground">
                        {isValidDate(message.email_timestamp) 
                          ? formatDistanceToNow(new Date(message.email_timestamp!), { addSuffix: true })
                          : 'Date unknown'}
                      </span>
                    </div>
                    
                    {/* Message Subject */}
                    {message.subject && (
                      <div className="text-sm font-medium mb-2 text-foreground">
                        {message.subject}
                      </div>
                    )}
                    
                    {/* Message Bubble - Lead Response */}
                    <div className="flex gap-2 sm:gap-3 mb-3">
                      <div className="shrink-0 mt-1">
                        <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-primary/10 flex items-center justify-center">
                          <User className="h-3.5 w-3.5 sm:h-4 sm:w-4 text-primary" />
                        </div>
                      </div>
                      <div className="flex-1 space-y-2 min-w-0">
                        <div className="flex items-baseline gap-2">
                          <span className="text-xs font-semibold text-foreground truncate">
                            {capitalizeName(message.lead_name)}
                          </span>
                        </div>
                        
                        <div className="grid grid-cols-1 lg:grid-cols-2 gap-2">
                          {/* Original Text */}
                          <div className="bg-primary/5 border border-primary/20 p-3 rounded-lg rounded-tl-none">
                            <div className="flex items-center gap-2 mb-1.5">
                              <span className="text-xs font-medium text-muted-foreground">Original</span>
                            </div>
                            <p className="text-xs text-foreground whitespace-pre-wrap break-words leading-relaxed">
                              {messageReplyText}
                            </p>
                          </div>
                          
                          {/* Translation */}
                          {isCurrentMessage && (
                            <div className="bg-accent/30 border border-accent/40 p-3 rounded-lg rounded-tr-none lg:rounded-tl-none lg:rounded-tr-lg">
                              <div className="flex items-center justify-between gap-2 mb-1.5">
                                <span className="text-xs font-medium text-muted-foreground">English</span>
                                {isTranslating && <Loader2 className="h-3 w-3 animate-spin" />}
                              </div>
                              {isTranslating ? (
                                <p className="text-xs text-muted-foreground italic">Translating...</p>
                              ) : translatedReply ? (
                                <p className="text-xs text-foreground whitespace-pre-wrap break-words leading-relaxed">
                                  {translatedReply}
                                </p>
                              ) : (
                                <div className="flex flex-col gap-2">
                                  <p className="text-xs text-muted-foreground italic">No translation yet</p>
                                  <Button 
                                    variant="outline" 
                                    size="sm" 
                                    onClick={translateReply}
                                    disabled={isTranslating}
                                    className="h-7 text-xs"
                                  >
                                    <Languages className="h-3 w-3 mr-1.5" />
                                    {isTranslating ? 'Translating...' : 'Translate'}
                                  </Button>
                                </div>
                              )}
                            </div>
                          )}
                          
                          {!isCurrentMessage && messageTranslation && (
                            <div className="bg-accent/30 border border-accent/40 p-3 rounded-lg rounded-tr-none lg:rounded-tl-none lg:rounded-tr-lg">
                              <div className="flex items-center gap-2 mb-1.5">
                                <span className="text-xs font-medium text-muted-foreground">English</span>
                              </div>
                              <p className="text-xs text-foreground whitespace-pre-wrap break-words leading-relaxed">
                                {messageTranslation}
                              </p>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </CardContent>
        </Card>

        {/* Property Information Section */}
        <PropertyInfoSection
          reply={enrichedReply}
          isEnriching={isEnriching}
          linkedPropertyPhotos={linkedPropertyPhotos}
        />

        {/* Notes Section - Responsive */}
        <Card>
          <CardHeader className="px-3 sm:px-4 md:px-6 py-3 sm:py-4">
            <Label htmlFor="notes" className="text-sm">Internal Notes</Label>
          </CardHeader>
          <CardContent className="px-3 sm:px-4 md:px-6 pb-3 sm:pb-4">
            <Textarea
              id="notes"
              placeholder="Add notes about this lead..."
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              rows={3}
              className="text-xs sm:text-sm resize-none"
            />
          </CardContent>
        </Card>

        {/* HubSpot Links - Show if deal exists */}
        {hubspotData?.dealId && hubspotData?.portalId && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 sm:gap-3">
            <Button
              variant="outline"
              className="h-10 sm:h-11 text-xs sm:text-sm"
              onClick={() => window.open(`https://app.hubspot.com/contacts/${hubspotData.portalId}/deal/${hubspotData.dealId}`, '_blank')}
            >
              <Eye className="mr-1.5 sm:mr-2 h-3.5 w-3.5 sm:h-4 sm:w-4" />
              <span className="truncate">See Deal in HubSpot</span>
            </Button>
            {hubspotData.contactId && (
              <Button
                variant="outline"
                className="h-10 sm:h-11 text-xs sm:text-sm"
                onClick={() => window.open(`https://app.hubspot.com/contacts/${hubspotData.portalId}/contact/${hubspotData.contactId}`, '_blank')}
              >
                <Eye className="mr-1.5 sm:mr-2 h-3.5 w-3.5 sm:h-4 sm:w-4" />
                <span className="truncate">See Contact in HubSpot</span>
              </Button>
            )}
          </div>
        )}

        {/* Sales Assignment Info - Show if sales rep assigned */}
        {enrichedReply.assigned_sales_rep_id && (
          <Card className="bg-emerald-50 dark:bg-emerald-950 border-emerald-200 dark:border-emerald-800">
            <CardContent className="pt-4 pb-4">
              <div className="flex items-start gap-3">
                <div className="rounded-full bg-emerald-500/10 p-2 flex-shrink-0">
                  <UserPlus className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                </div>
                <div className="flex-1">
                  <h4 className="font-semibold text-sm text-emerald-900 dark:text-emerald-100 mb-1">
                    Sales Rep Assigned
                  </h4>
                  <p className="text-sm text-emerald-700 dark:text-emerald-300">
                    {enrichedReply.instantly_data?.assigned_sales_rep_name || 'Sales Representative'}
                  </p>
                  {enrichedReply.detected_region && (
                    <p className="text-xs text-emerald-600 dark:text-emerald-400 mt-1">
                      Region: {enrichedReply.detected_region}
                    </p>
                  )}
                </div>
              </div>
            </CardContent>
          </Card>
        )}

        {/* Action Buttons Section */}
        <ActionsSection
          reply={enrichedReply}
          isEnriching={isEnriching}
          enrichmentFailed={enrichmentFailed}
          hasBookingUrl={hasBookingUrl}
          actionsDisabled={actionsDisabled}
          hubspotData={hubspotData}
          isAdmin={isAdmin}
          markPropertyAsLive={markPropertyAsLive}
          onHandleThis={onHandleThis}
          onHandleThisTopProperty={onHandleThisTopProperty}
          onSendToSales={onSendToSales}
          onSendToSalesTopProperty={onSendToSalesTopProperty}
          onSkip={onSkip}
          onReject={() => setIsRejectDialogOpen(true)}
          onBlocklist={() => setShowBlocklistDialog(true)}
          onRefreshData={enrichReplyData}
        />


        {/* Reject Property Dialog */}
        {enrichedReply && (
        <RejectPropertyDialog
          open={isRejectDialogOpen}
          onOpenChange={setIsRejectDialogOpen}
          reply={enrichedReply}
          language={selectedLanguage}
          onLanguageChange={setSelectedLanguage}
        />
        )}

        {/* Edit Contact Dialog */}
        {enrichedReply && (
          <EditContactDialog
            replyId={enrichedReply.id}
            currentName={getDisplayName()}
            currentPhone={getDisplayPhone()}
            open={isEditContactOpen}
            onOpenChange={setIsEditContactOpen}
            onSaved={() => {
              enrichReplyData();
            }}
          />
        )}

        {/* Blocklist Dialog */}
        {showBlocklistDialog && enrichedReply && (
          <BlocklistDialog
            email={enrichedReply.lead_email}
            replyId={enrichedReply.id}
            onClose={() => setShowBlocklistDialog(false)}
          />
        )}
      </div>
    </ScrollArea>
  );
}
