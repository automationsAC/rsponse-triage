import { useState, useEffect, useRef, useMemo } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { AppLayout } from "@/components/layout/AppLayout";
import { ReplyCard } from "@/components/inbox/ReplyCard";
import { ReplyDetailPanel } from "@/components/inbox/ReplyDetailPanel";
import { SyncJobStatus } from "@/components/inbox/SyncJobStatus";
import { SyncStatusIndicator } from "@/components/inbox/SyncStatusIndicator";
import { BulkReEnrichDialog } from "@/components/inbox/BulkReEnrichDialog";
import { KanbanBoard } from "@/components/inbox/kanban/KanbanBoard";
import { RefreshIndicator } from "@/components/shared/RefreshIndicator";
import { InboxFilters } from "@/components/inbox/InboxFilters";
import { PropertyGroupDialog, PropertyGroup } from "@/components/inbox/PropertyGroupDialog";
import { useInboxData, Reply } from "@/hooks/useInboxData";
import { useInboxSearch } from "@/hooks/useInboxSearch";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import {
  Pagination,
  PaginationContent,
  PaginationEllipsis,
  PaginationItem,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
} from "@/components/ui/pagination";
import { useDebounce } from "@/hooks/useDebounce";
import { retryWithBackoff, classifyError, getErrorMessage } from "@/hooks/useRetryFetch";
import { useNetworkStatus } from "@/hooks/useNetworkStatus";
import { RefreshCw, ArrowUp, Bell, ChevronLeft, ChevronRight, List, Columns } from "lucide-react";
import { toast } from "sonner";
import type { User, Session } from "@supabase/supabase-js";
import notificationSound from "@/assets/notification-sound.mp3";
import eagleNotificationSound from "@/assets/eagle-notification.mp3";
import { useVirtualizer } from "@tanstack/react-virtual";
import { getCountryCodeNormalized, isValidCountryValue, getCountryName } from "@/lib/countryMapping";

type SyncErrorType = 'network' | 'extension_blocked' | 'timeout' | 'server' | 'unknown' | null;

// Valid countries supported by the webhook service
const VALID_WEBHOOK_COUNTRIES = ['AT', 'HR', 'DE', 'IT', 'PL', 'ES', 'FR', 'NL', 'BE', 'CH', 'PT', 'CZ', 'SI', 'HU', 'SK', 'GR'];

// Use Reply type from useInboxData hook

interface ThreadGroup {
  thread_id: string;
  replies: Reply[];
  latest_reply: Reply;
  message_count: number;
}

const Inbox = () => {
  const queryClient = useQueryClient();
  const { user, session, userOrgId } = useAuth();
  const [userProfile, setUserProfile] = useState<{ full_name: string | null; hubspot_owner_id?: string | null } | null>(null);
  const [selectedReply, setSelectedReply] = useState<Reply | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  
  const [searchQuery, setSearchQuery] = useState("");
  const [lastSyncTime, setLastSyncTime] = useState<Date | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [syncErrorType, setSyncErrorType] = useState<SyncErrorType>(null);
  const [syncRetryAttempt, setSyncRetryAttempt] = useState(0);
  const debouncedSearchQuery = useDebounce(searchQuery, 400);
  const [statusFilter, setStatusFilter] = useState("all");
  const [campaignFilter, setCampaignFilter] = useState("all");
  const [analystFilter, setAnalystFilter] = useState("all");
  const [isSyncing, setIsSyncing] = useState(false);
  const [sortOrder, setSortOrder] = useState<"newest" | "oldest">("newest");
  const [showScrollTop, setShowScrollTop] = useState(false);
  const scrollPositionRef = useRef(0);
  const replyListRef = useRef<HTMLDivElement>(null);
  
  // Network status for better error detection
  const { isOnline } = useNetworkStatus();
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const eagleAudioRef = useRef<HTMLAudioElement | null>(null);
  const notifiedReplyIdsRef = useRef<Set<string>>(new Set());
  const [currentPage, setCurrentPage] = useState(1);
  const [dateFrom, setDateFrom] = useState<Date | undefined>(undefined);
  const [dateTo, setDateTo] = useState<Date | undefined>(undefined);
  const [isSyncingLeads, setIsSyncingLeads] = useState(false);
  const [viewMode, setViewMode] = useState<"list" | "kanban">("list");
  
  // Property Group Dialog state
  const [showPropertyGroupDialog, setShowPropertyGroupDialog] = useState(false);
  const [pendingHandleAction, setPendingHandleAction] = useState<{
    type: 'handle_this' | 'handle_this_top';
    replyId?: string;
  } | null>(null);
  const [isProcessingHandle, setIsProcessingHandle] = useState(false);

  // Kanban needs all replies to distribute across columns; list uses small pages
  const pageSize = viewMode === "kanban" ? 10000 : 20;

  // Use the new useInboxData hook with smart polling and pagination
  const {
    replies: cachedReplies,
    campaigns,
    analysts,
    totalCount,
    unhandledCount,
    isLoading: loading,
    error,
    refetch,
    pendingUpdates,
    clearPendingUpdates,
    lastUpdated,
    isFetching,
  } = useInboxData(userOrgId, { isDialogOpen: !!selectedReply, page: currentPage, pageSize });

  // Server-side search for comprehensive results
  const {
    data: searchResults,
    isLoading: isSearching,
  } = useInboxSearch({
    search: debouncedSearchQuery,
    organizationId: userOrgId,
    analyst: analystFilter,
    campaign: campaignFilter,
    status: statusFilter,
    dateFrom,
    dateTo,
  });

  // Use search results when searching, otherwise use cached data
  const isSearchActive = debouncedSearchQuery.trim().length >= 2;
  const replies = isSearchActive && searchResults ? searchResults.replies : cachedReplies;

  // Initialize audio
  useEffect(() => {
    audioRef.current = new Audio(notificationSound);
    audioRef.current.volume = 0.5;
    eagleAudioRef.current = new Audio(eagleNotificationSound);
    eagleAudioRef.current.volume = 0.5;
  }, []);

  // Invalidate cache on auth state change to fix stale data issues
  useEffect(() => {
    if (user && userOrgId) {
      queryClient.invalidateQueries({ queryKey: ["inbox-replies", userOrgId] });
    }
  }, [user?.id, userOrgId, queryClient]);

  // Update browser tab title with pending updates
  useEffect(() => {
    if (pendingUpdates > 0) {
      document.title = `(${pendingUpdates}) Inbox - ReplyFlow`;
    } else {
      document.title = 'Inbox - ReplyFlow';
    }
  }, [pendingUpdates]);

  // Fetch user profile for notification sounds
  useEffect(() => {
    if (user) {
      fetchUserProfile();
      checkAdminStatus();
    }
  }, [user]);

  const fetchUserProfile = async () => {
    if (!user?.id) return;
    const { data } = await supabase
      .from('profiles')
      .select('full_name, hubspot_owner_id')
      .eq('id', user.id)
      .single();
    if (data) {
      setUserProfile(data);
    }
  };

  const checkAdminStatus = async () => {
    if (!user?.id) return;
    const { data } = await supabase
      .from('user_roles')
      .select('role')
      .eq('user_id', user.id)
      .eq('role', 'admin');
    setIsAdmin(data && data.length > 0);
  };

  // Notification sounds are now handled by useInboxData hook via pendingUpdates

  // Removed auto-clear - popup stays until user dismisses it

  const syncInstantlyReplies = async (showToast = false, clearNotifications = false) => {
    setIsSyncing(true);
    setSyncError(null);
    setSyncErrorType(null);
    setSyncRetryAttempt(0);
    
    try {
      // Check if offline first
      if (!isOnline) {
        setSyncError('Network offline');
        setSyncErrorType('network');
        if (showToast) {
          toast.error("You're offline. Please check your internet connection.", { id: 'sync-toast' });
        }
        setIsSyncing(false);
        return;
      }
      
      // Clear notification count if requested
      if (clearNotifications) {
        clearPendingUpdates();
        notifiedReplyIdsRef.current.clear();
      }
      
      if (showToast) {
        toast.loading("Syncing all replies from Instantly...", { id: 'sync-toast' });
      }
      
      const session = await supabase.auth.getSession();
      
      // Use retry logic with exponential backoff
      const result = await retryWithBackoff(
        async () => {
          // Add timeout to prevent hanging
          const timeoutPromise = new Promise((_, reject) => 
            setTimeout(() => reject(new Error('Sync timeout')), 30000)
          );
          
          const syncPromise = supabase.functions.invoke('sync-instantly-replies', {
            headers: {
              Authorization: `Bearer ${session.data.session?.access_token}`,
            },
          });
          
          const response = await Promise.race([syncPromise, timeoutPromise]) as any;
          
          if (response.error) {
            throw new Error(response.error.message || 'Sync failed');
          }
          
          return response.data;
        },
        {
          maxRetries: 3,
          baseDelay: 500,
          maxDelay: 4000,
          onRetry: (attempt) => {
            setSyncRetryAttempt(attempt);
            if (showToast) {
              toast.loading(`Retrying sync... (${attempt}/3)`, { id: 'sync-toast' });
            }
          }
        }
      );
      
      if (result.error) {
        console.error('Sync error after retries:', result.error);
        setSyncError(result.error.message);
        setSyncErrorType(result.errorType);
        
        const userMessage = getErrorMessage(result.errorType);
        if (showToast) {
          toast.error(userMessage, { id: 'sync-toast' });
        }
      } else {
        setLastSyncTime(new Date());
        setSyncRetryAttempt(0);
        
        if (showToast) {
          const successMsg = result.wasRetried 
            ? `Synced ${result.data?.new || 0} replies (succeeded after retry)`
            : `Successfully synced ${result.data?.new || 0} new replies`;
          toast.success(successMsg, { id: 'sync-toast' });
        }
        
        // Refetch data using React Query
        await refetch();
      }
    } catch (error: any) {
      console.error('Sync error:', error);
      const errorType = classifyError(error);
      setSyncError(error.message);
      setSyncErrorType(errorType);
      
      if (showToast) {
        toast.error(getErrorMessage(errorType), { id: 'sync-toast' });
      }
    } finally {
      setIsSyncing(false);
    }
  };

  // fetchReplies and mergeReplies are now handled by useInboxData hook

  const handleViewNewReplies = () => {
    // Clear notification count and notified IDs
    clearPendingUpdates();
    notifiedReplyIdsRef.current.clear();
    
    // Reset filters to show new status replies
    setSearchQuery("");
    setStatusFilter("new");
    setCampaignFilter("all");
    setDateFrom(undefined);
    setDateTo(undefined);
    setCurrentPage(1);
    
    // Refetch data
    refetch();
    replyListRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
    
    // Optionally trigger background sync (fire-and-forget) to get latest data
    syncInstantlyReplies(false, false).catch(_err => {
      // Background sync failed silently
    });
    
    // Note: Replies are marked as read naturally when user clicks on them in ReplyCard
  };

  const logAction = async (replyId: string, actionType: string, additionalData: any = {}) => {
    try {
      // Get organization_id from the reply
      const reply = replies.find(r => r.id === replyId);
      if (!reply) return;

      const { data: profile } = await supabase
        .from("profiles")
        .select("organization_id")
        .eq("id", user?.id)
        .single();

      await supabase.from("action_logs").insert({
        reply_id: replyId,
        action_type: actionType,
        performed_by: user?.id,
        organization_id: profile?.organization_id,
        additional_data: additionalData
      });
    } catch (error) {
      console.error("Error logging action:", error);
    }
  };

  // Show property group dialog before handling
  const handleHandleThis = async () => {
    if (!selectedReply || !user) return;
    setPendingHandleAction({ type: 'handle_this' });
    setShowPropertyGroupDialog(true);
  };

  const handleHandleThisTopProperty = async () => {
    if (!selectedReply || !user) return;
    setPendingHandleAction({ type: 'handle_this_top' });
    setShowPropertyGroupDialog(true);
  };

  // Actual processing after group selection
  const processHandleWithGroup = async (group: PropertyGroup) => {
    if (!selectedReply || !user || !pendingHandleAction) return;
    
    setIsProcessingHandle(true);
    const isTopProperty = pendingHandleAction.type === 'handle_this_top';
    
    try {
      await toast.promise(
        (async () => {
          const session = await supabase.auth.getSession();
          const { data, error } = await supabase.functions.invoke('handle-reply', {
            body: { 
              replyId: selectedReply.id, 
              actionType: 'handle_this', 
              isTopProperty,
              group 
            },
            headers: {
              Authorization: `Bearer ${session.data.session?.access_token}`,
            },
          });
          
          if (error) throw error;

          // Update handled_leads for top property
          if (isTopProperty) {
            try {
              await supabase
                .from('handled_leads')
                .update({ top_property_override: true })
                .eq('reply_id', selectedReply.id);
            } catch (updateError) {
              console.error('Error updating handled_leads:', updateError);
            }
          }

          // Warn if webhook was skipped due to country
          if (data?.webhookError && data.webhookError.includes('Country not supported')) {
            toast.warning(`${isTopProperty ? 'Top property' : 'Reply'} assigned but webhook skipped - country not set.`, { duration: 5000 });
          } else if (data?.webhookError) {
            toast.warning(`${isTopProperty ? 'Top property' : 'Reply'} assigned but webhook delivery may have issues`, { duration: 5000 });
          }

          // Forward email to user's email address
          try {
            const { error: forwardError } = await supabase.functions.invoke('forward-email', {
              body: { replyId: selectedReply.id }
            });
            
            if (forwardError) {
              console.error('Forward email error:', forwardError);
            }
          } catch (forwardError) {
            console.error('Error forwarding email:', forwardError);
          }

          await refetch();
          return data;
        })(),
        {
          loading: isTopProperty ? 'Assigning top property...' : 'Processing reply...',
          success: isTopProperty ? 'Top property successfully assigned!' : 'Reply assigned to you',
          error: (err) => err.message || 'Failed to process reply'
        }
      );
    } catch (error) {
      console.error("Error handling reply:", error);
    } finally {
      setIsProcessingHandle(false);
      setShowPropertyGroupDialog(false);
      setPendingHandleAction(null);
    }
  };

  const handlePropertyGroupConfirm = (group: PropertyGroup) => {
    processHandleWithGroup(group);
  };

  const handlePropertyGroupClose = () => {
    setShowPropertyGroupDialog(false);
    setPendingHandleAction(null);
  };

  const handleSendToSales = async () => {
    if (!selectedReply || !user) return;
    try {
      toast.promise(
        (async () => {
          // Call handle-reply to update status and send webhook atomically
          const session = await supabase.auth.getSession();
          const { data, error } = await supabase.functions.invoke('handle-reply', {
            body: { replyId: selectedReply.id, actionType: 'sent_to_sales', isTopProperty: false },
            headers: {
              Authorization: `Bearer ${session.data.session?.access_token}`,
            },
          });
          
          if (error) throw error;

          // Warn if webhook was skipped due to country
          if (data?.webhookError && data.webhookError.includes('Country not supported')) {
            toast.warning('Reply sent to sales but webhook skipped - country not set. Please set country in Handled Leads.', { duration: 5000 });
          } else if (data?.webhookError) {
            toast.warning('Reply sent to sales but webhook delivery may have issues', { duration: 5000 });
          }

          await refetch();
          return data;
        })(),
        {
          loading: 'Assigning to sales team...',
          success: 'Reply assigned to sales team',
          error: (err) => err.message || 'Failed to assign to sales'
        }
      );
    } catch (error) {
      console.error("Error sending to sales:", error);
    }
  };

  const handleSendToSalesTopProperty = async () => {
    if (!selectedReply || !user) return;
    try {
      toast.promise(
        (async () => {
          // Call handle-reply to update status, mark as top property, and send webhook atomically
          const session = await supabase.auth.getSession();
          const { data, error } = await supabase.functions.invoke('handle-reply', {
            body: { replyId: selectedReply.id, actionType: 'sent_to_sales', isTopProperty: true },
            headers: {
              Authorization: `Bearer ${session.data.session?.access_token}`,
            },
          });
          
          if (error) throw error;

          // Update handled_leads to mark as top property (backup)
          try {
            await supabase
              .from('handled_leads')
              .update({ top_property_override: true })
              .eq('reply_id', selectedReply.id);
          } catch (updateError) {
            console.error('Error updating handled_leads:', updateError);
          }

          // Warn if webhook was skipped due to country
          if (data?.webhookError && data.webhookError.includes('Country not supported')) {
            toast.warning('Top property sent to sales but webhook skipped - country not set. Please set country in Handled Leads.', { duration: 5000 });
          } else if (data?.webhookError) {
            toast.warning('Top property sent to sales but webhook delivery may have issues', { duration: 5000 });
          }

          await refetch();
          return data;
        })(),
        {
          loading: 'Sending top property to sales team...',
          success: 'Top property successfully sent to sales!',
          error: (err) => err.message || 'Failed to send top property to sales'
        }
      );
    } catch (error) {
      console.error("Error sending top property to sales:", error);
    }
  };

  const handleSkip = async () => {
    if (!selectedReply) return;

    try {
      const { error } = await supabase
        .from("replies")
        .update({ status: "done" })
        .eq("id", selectedReply.id);

      if (error) throw error;

      // Log the action
      await logAction(selectedReply.id, "skipped", {
        previous_status: selectedReply.status
      });
      
      toast.success("Reply skipped");
      refetch();
    } catch (error) {
      toast.error("Error skipping reply");
      console.error("Error skipping reply:", error);
    }
  };

  const syncCampaignLeads = async () => {
    setIsSyncingLeads(true);
    try {
      const { data, error } = await supabase.functions.invoke('sync-campaign-leads');
      
      if (error) {
        console.error('Sync leads error:', error);
        toast.error("Failed to sync campaign leads");
      } else {
        toast.success(data?.message || "Campaign leads synced successfully");
        await refetch();
      }
    } catch (error) {
      console.error('Sync leads error:', error);
      toast.error("Failed to sync campaign leads");
    } finally {
      setIsSyncingLeads(false);
    }
  };

  // handleStatusUpdate is now handled by React Query refetch

  // Memoize filtered replies to avoid recalculation on every render
  // When server-side search is active, filters are already applied by the edge function
  const filteredReplies = useMemo(() => {
    // If server-side search is active, the edge function already applied search + filters
    // Only apply client-side filters that the edge function doesn't handle (e.g., "handled_by_me")
    if (isSearchActive && searchResults) {
      return replies
        .filter(reply => {
          // "handled_by_me" is a client-side computed filter
          if (statusFilter === "handled_by_me") {
            return reply.assigned_to === user?.id && reply.status !== "rejected" && reply.status !== "autoresponder" && reply.status !== "done";
          }
          return true;
        })
        .sort((a, b) => {
          const dateA = new Date(a.email_timestamp || a.created_at).getTime();
          const dateB = new Date(b.email_timestamp || b.created_at).getTime();
          return sortOrder === "newest" ? dateB - dateA : dateA - dateB;
        });
    }

    // No search active - apply all client-side filters
    return replies
      .filter(reply => {
        const matchesSearch = 
          reply.lead_name?.toLowerCase().includes(debouncedSearchQuery.toLowerCase()) ||
          reply.lead_email?.toLowerCase().includes(debouncedSearchQuery.toLowerCase()) ||
          reply.company_name?.toLowerCase().includes(debouncedSearchQuery.toLowerCase()) ||
          reply.subject?.toLowerCase().includes(debouncedSearchQuery.toLowerCase()) ||
          reply.property_name?.toLowerCase().includes(debouncedSearchQuery.toLowerCase());
        
        let matchesStatus = true;
        if (statusFilter === "handled_by_me") {
          matchesStatus = reply.assigned_to === user?.id && reply.status !== "rejected" && reply.status !== "autoresponder" && reply.status !== "done";
        } else if (statusFilter === "new") {
          // "Not Handled Yet" excludes autoresponders
          matchesStatus = reply.status === "new";
        } else if (statusFilter !== "all") {
          matchesStatus = reply.status === statusFilter;
        }
        
        const matchesCampaign = campaignFilter === "all" || reply.campaign_name === campaignFilter;
        
        // Analyst filter
        const matchesAnalyst = analystFilter === "all" || reply.assigned_to === analystFilter;
        
        // Date range filter
        const replyDate = new Date(reply.email_timestamp || reply.created_at);
        let matchesDateRange = true;
        if (dateFrom && replyDate < dateFrom) {
          matchesDateRange = false;
        }
        if (dateTo) {
          const endOfDay = new Date(dateTo);
          endOfDay.setHours(23, 59, 59, 999);
          if (replyDate > endOfDay) {
            matchesDateRange = false;
          }
        }
        
        return matchesSearch && matchesStatus && matchesCampaign && matchesAnalyst && matchesDateRange;
      })
      .sort((a, b) => {
        const dateA = new Date(a.email_timestamp || a.created_at).getTime();
        const dateB = new Date(b.email_timestamp || b.created_at).getTime();
        return sortOrder === "newest" ? dateB - dateA : dateA - dateB;
      });
  }, [replies, debouncedSearchQuery, statusFilter, campaignFilter, analystFilter, dateFrom, dateTo, sortOrder, user?.id, isSearchActive, searchResults]);

  // Memoize thread grouping to avoid recalculation on every render
  const threadGroups = useMemo(() => {
    const groups: ThreadGroup[] = [];
    const threadMap = new Map<string, ThreadGroup>();
    
    filteredReplies.forEach(reply => {
      // Use thread_id if available, otherwise fallback to lead_email as unique identifier
      const threadKey = reply.thread_id || `email_${reply.lead_email}`;
      
      if (!threadMap.has(threadKey)) {
        const group: ThreadGroup = {
          thread_id: threadKey,
          replies: [reply],
          latest_reply: reply,
          message_count: 1
        };
        threadMap.set(threadKey, group);
        groups.push(group);
      } else {
        const group = threadMap.get(threadKey)!;
        group.replies.push(reply);
        group.message_count = group.replies.length;
        
        // Update latest reply if this one is newer
        const currentLatest = new Date(group.latest_reply.email_timestamp || group.latest_reply.created_at).getTime();
        const thisReply = new Date(reply.email_timestamp || reply.created_at).getTime();
        if (thisReply > currentLatest) {
          group.latest_reply = reply;
        }
      }
    });
    
    return groups;
  }, [filteredReplies]);

  // Virtual scrolling setup
  const parentRef = useRef<HTMLDivElement>(null);
  
  const rowVirtualizer = useVirtualizer({
    count: threadGroups.length,
    getScrollElement: () => parentRef.current,
    estimateSize: () => 180, // Estimated height of ReplyCard
    overscan: 5, // Render 5 extra items above/below viewport
  });

  // Reset virtualizer and page when filters change
  useEffect(() => {
    if (parentRef.current) {
      parentRef.current.scrollTop = 0;
    }
    setCurrentPage(1);
  }, [debouncedSearchQuery, statusFilter, campaignFilter, sortOrder, dateFrom, dateTo]);

  return (
    <AppLayout>
      <div className="h-full flex flex-col gap-6">
        {/* Header */}
        <div className="space-y-4">
            <div className="flex items-center justify-between">
            <div>
              <h1 className="text-3xl font-bold">Inbox</h1>
              <p className="text-muted-foreground">Manage incoming replies from campaigns</p>
            </div>
            <div className="flex gap-2 items-center">
              <SyncStatusIndicator 
                lastSyncTime={lastSyncTime || undefined}
                isSyncing={isSyncing}
                syncError={syncError}
                syncErrorType={syncErrorType}
                retryAttempt={syncRetryAttempt}
                maxRetries={3}
              />
              <div className="flex gap-2 border rounded-lg p-1">
                <Button
                  variant={viewMode === "list" ? "secondary" : "ghost"}
                  size="sm"
                  onClick={() => setViewMode("list")}
                >
                  <List className="h-4 w-4 mr-2" />
                  List
                </Button>
                <Button
                  variant={viewMode === "kanban" ? "secondary" : "ghost"}
                  size="sm"
                  onClick={() => setViewMode("kanban")}
                >
                  <Columns className="h-4 w-4 mr-2" />
                  Kanban
                </Button>
              </div>
              <Button onClick={() => syncInstantlyReplies(true, true)} variant="outline" disabled={isSyncing}>
                <RefreshCw className={`h-4 w-4 mr-2 ${isSyncing ? 'animate-spin' : ''}`} />
                Refresh
              </Button>
            </div>
          </div>

          {/* Sync Job Status */}
          <SyncJobStatus />

          {/* Filters */}
          <InboxFilters
            searchQuery={searchQuery}
            setSearchQuery={setSearchQuery}
            debouncedSearchQuery={debouncedSearchQuery}
            isSearching={isSearching}
            isSearchActive={isSearchActive}
            searchResultsCount={searchResults?.totalCount}
            statusFilter={statusFilter}
            setStatusFilter={setStatusFilter}
            campaignFilter={campaignFilter}
            setCampaignFilter={setCampaignFilter}
            analystFilter={analystFilter}
            setAnalystFilter={setAnalystFilter}
            sortOrder={sortOrder}
            setSortOrder={setSortOrder}
            dateFrom={dateFrom}
            setDateFrom={setDateFrom}
            dateTo={dateTo}
            setDateTo={setDateTo}
            campaigns={campaigns}
            analysts={analysts}
          />
        </div>

        {/* Content Area */}
        {viewMode === "kanban" ? (
          <div className="flex-1 min-h-0">
            <KanbanBoard
              replies={filteredReplies}
              user={user}
              onRefresh={() => refetch()}
              onHandleThis={async (replyId) => {
                const reply = replies.find(r => r.id === replyId);
                if (reply) {
                  setSelectedReply(reply);
                  await handleHandleThis();
                }
              }}
              onHandleThisTopProperty={async (replyId) => {
                const reply = replies.find(r => r.id === replyId);
                if (reply) {
                  setSelectedReply(reply);
                  await handleHandleThisTopProperty();
                }
              }}
              onSendToSales={async (replyId) => {
                const reply = replies.find(r => r.id === replyId);
                if (reply) {
                  setSelectedReply(reply);
                  await handleSendToSales();
                }
              }}
              onSkip={async (replyId) => {
                const reply = replies.find(r => r.id === replyId);
                if (reply) {
                  setSelectedReply(reply);
                  await handleSkip();
                }
              }}
              isAdmin={isAdmin}
            />
          </div>
        ) : (
          <div className="flex-1 grid grid-cols-1 lg:grid-cols-[320px_1fr] gap-6 min-h-0 relative">
          {/* New Replies Indicator */}
          {pendingUpdates > 0 && (
            <Button
              variant="default"
              size="sm"
              className="absolute top-0 left-1/2 -translate-x-1/2 z-50 shadow-lg animate-in fade-in slide-in-from-top-2"
              onClick={handleViewNewReplies}
            >
              <Bell className="h-4 w-4 mr-2" />
              {pendingUpdates} new {pendingUpdates === 1 ? 'reply' : 'replies'} - Click to refresh
            </Button>
          )}

          {/* Reply List with Pagination */}
          <div className="flex flex-col h-full">
            <div 
              ref={parentRef}
              className="flex-1 overflow-auto pr-2"
              id="reply-list-container"
              onScroll={(e) => {
                const target = e.target as HTMLDivElement;
                setShowScrollTop(target.scrollTop > 300);
              }}
            >
              {loading ? (
                <p className="text-center text-muted-foreground py-8">Loading replies...</p>
              ) : error ? (
                <div className="text-center py-8 space-y-4">
                  <p className="text-destructive">Failed to load inbox data</p>
                  <p className="text-sm text-muted-foreground">{error.message}</p>
                  <Button onClick={() => refetch()} variant="outline" size="sm">
                    <RefreshCw className="h-4 w-4 mr-2" />
                    Try Again
                  </Button>
                </div>
              ) : threadGroups.length === 0 ? (
                <p className="text-center text-muted-foreground py-8">No replies found</p>
              ) : (
                <div
                  style={{
                    height: `${rowVirtualizer.getTotalSize()}px`,
                    width: '100%',
                    position: 'relative',
                  }}
                >
                  {rowVirtualizer.getVirtualItems().map((virtualRow) => {
                    const thread = threadGroups[virtualRow.index];
                    return (
                      <div
                        key={virtualRow.key}
                        style={{
                          position: 'absolute',
                          top: 0,
                          left: 0,
                          width: '100%',
                          transform: `translateY(${virtualRow.start}px)`,
                        }}
                      >
                        <div className="pb-3">
                          <ReplyCard
                            id={thread.latest_reply.id}
                            leadName={thread.latest_reply.lead_name || "Unknown Lead"}
                            companyName={thread.latest_reply.company_name || undefined}
                            propertyName={thread.latest_reply.instantly_data?.enriched?.property_name}
                            subject={thread.latest_reply.subject}
                            bodyPreview={thread.latest_reply.body?.substring(0, 150) + "..." || ""}
                            status={thread.latest_reply.status}
                            createdAt={thread.latest_reply.email_timestamp || thread.latest_reply.created_at}
                            isRead={thread.latest_reply.is_read}
                            campaignName={thread.latest_reply.campaign_name || undefined}
                            isSelected={selectedReply?.id === thread.latest_reply.id}
                            onClick={() => setSelectedReply(thread.latest_reply)}
                            assignedTo={thread.latest_reply.assigned_to}
                            assignedUserName={thread.latest_reply.assigned_user_name}
                            currentUserId={user?.id}
                            notes={thread.latest_reply.notes}
                            threadId={thread.thread_id}
                            messageCount={thread.message_count}
                            isTopProperty={thread.latest_reply.is_top_property}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Pagination Controls */}
            {!isSearchActive && totalCount > pageSize && (
              <div className="py-3 border-t bg-background/95">
                <div className="flex items-center justify-between text-sm text-muted-foreground mb-2 px-1">
                  <span>
                    Showing {((currentPage - 1) * pageSize) + 1}-{Math.min(currentPage * pageSize, totalCount)} of {totalCount} replies
                  </span>
                  <span>Page {currentPage} of {Math.ceil(totalCount / pageSize)}</span>
                </div>
                <Pagination>
                  <PaginationContent>
                    <PaginationItem>
                      <PaginationPrevious 
                        onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                        aria-disabled={currentPage === 1}
                        className={currentPage === 1 ? "pointer-events-none opacity-50" : "cursor-pointer"}
                      />
                    </PaginationItem>
                    
                    {/* First page */}
                    <PaginationItem>
                      <PaginationLink 
                        onClick={() => setCurrentPage(1)}
                        isActive={currentPage === 1}
                      >
                        1
                      </PaginationLink>
                    </PaginationItem>
                    
                    {/* Ellipsis if needed */}
                    {currentPage > 3 && (
                      <PaginationItem>
                        <PaginationEllipsis />
                      </PaginationItem>
                    )}
                    
                    {/* Pages around current */}
                    {Array.from({ length: Math.ceil(totalCount / pageSize) }, (_, i) => i + 1)
                      .filter(page => 
                        page !== 1 && 
                        page !== Math.ceil(totalCount / pageSize) && 
                        Math.abs(page - currentPage) <= 1
                      )
                      .map(page => (
                        <PaginationItem key={page}>
                          <PaginationLink 
                            onClick={() => setCurrentPage(page)}
                            isActive={currentPage === page}
                          >
                            {page}
                          </PaginationLink>
                        </PaginationItem>
                      ))
                    }
                    
                    {/* Ellipsis if needed */}
                    {currentPage < Math.ceil(totalCount / pageSize) - 2 && (
                      <PaginationItem>
                        <PaginationEllipsis />
                      </PaginationItem>
                    )}
                    
                    {/* Last page */}
                    {Math.ceil(totalCount / pageSize) > 1 && (
                      <PaginationItem>
                        <PaginationLink 
                          onClick={() => setCurrentPage(Math.ceil(totalCount / pageSize))}
                          isActive={currentPage === Math.ceil(totalCount / pageSize)}
                        >
                          {Math.ceil(totalCount / pageSize)}
                        </PaginationLink>
                      </PaginationItem>
                    )}
                    
                    <PaginationItem>
                      <PaginationNext 
                        onClick={() => setCurrentPage(p => Math.min(Math.ceil(totalCount / pageSize), p + 1))}
                        aria-disabled={currentPage === Math.ceil(totalCount / pageSize)}
                        className={currentPage === Math.ceil(totalCount / pageSize) ? "pointer-events-none opacity-50" : "cursor-pointer"}
                      />
                    </PaginationItem>
                  </PaginationContent>
                </Pagination>
              </div>
            )}
          </div>

          {/* Scroll to Top Button */}
          {showScrollTop && (
            <Button
              variant="secondary"
              size="icon"
              className="fixed bottom-6 left-6 rounded-full shadow-lg z-50"
              onClick={() => {
                const container = document.getElementById("reply-list-container");
                container?.scrollTo({ top: 0, behavior: "smooth" });
              }}
            >
              <ArrowUp className="h-4 w-4" />
            </Button>
          )}

          {/* Reply Detail */}
          <div className="bg-card rounded-lg border overflow-hidden">
            <ReplyDetailPanel
              reply={selectedReply}
              onHandleThis={handleHandleThis}
              onHandleThisTopProperty={handleHandleThisTopProperty}
              onSendToSales={handleSendToSales}
              onSendToSalesTopProperty={handleSendToSalesTopProperty}
              onSkip={handleSkip}
              isAdmin={isAdmin}
              unhandledCount={unhandledCount}
            />
          </div>
        </div>
        )}
      </div>

      {/* Property Group Selection Dialog */}
      <PropertyGroupDialog
        open={showPropertyGroupDialog}
        onClose={handlePropertyGroupClose}
        onConfirm={handlePropertyGroupConfirm}
        isLoading={isProcessingHandle}
      />
    </AppLayout>
  );
};

export default Inbox;
