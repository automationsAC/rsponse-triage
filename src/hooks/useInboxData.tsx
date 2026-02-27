import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useEffect, useState } from "react";
import { useSmartPolling } from "./useSmartPolling";

// Light reply interface for list/kanban (no body, no instantly_data by default)
export interface Reply {
  id: string;
  lead_name: string;
  lead_email: string;
  company_name: string | null;
  subject: string;
  body?: string; // Only loaded on-demand when viewing details
  status: string;
  is_read: boolean;
  campaign_name: string | null;
  campaign_id: string;
  created_at: string;
  email_timestamp: string | null;
  property_id: string | null;
  property_name?: string | null;
  /**
   * Lightweight field extracted from instantly_data.enriched.booking_url in the list query.
   * Keeps Kanban warnings stable without loading full instantly_data.
   */
  booking_url?: string | null;
  assigned_to: string | null;
  assigned_user_name?: string | null;
  assigned_sales_rep_id?: string | null;
  assigned_sales_rep_name?: string | null;
  is_top_property?: boolean | null;
  instantly_data?: any; // Only loaded on-demand when viewing details
  notes?: string | null;
  thread_id?: string | null;
  country?: string | null;
  detected_region?: string | null;
  external_property_uuid?: string | null;
  // Additional fields used in detail views
  extracted_contact_name?: string | null;
  corrected_contact_name?: string | null;
  corrected_contact_phone?: string | null;
}

interface Campaign {
  id: string;
  name: string;
}

export interface Analyst {
  id: string;
  full_name: string | null;
  email: string;
}

interface UseInboxDataOptions {
  isDialogOpen?: boolean;
  page?: number;
  pageSize?: number;
}

export const useInboxData = (organizationId: string | null, options: UseInboxDataOptions = {}) => {
  const queryClient = useQueryClient();
  const [pendingUpdates, setPendingUpdates] = useState(0);
  
  const { isDialogOpen = false, page = 1, pageSize = 50 } = options;

  // Smart polling that pauses when dialog is open
  const { pollingInterval } = useSmartPolling({
    baseInterval: 5 * 60 * 1000, // 5 minutes
    isDialogOpen,
    enabled: !!organizationId,
  });

  // Fetch replies with React Query and pagination
  const repliesQuery = useQuery({
    queryKey: ["inbox-replies", organizationId, page, pageSize],
    queryFn: async () => {
      if (!organizationId) {
        console.log('useInboxData: No organization ID, returning empty data');
        return { replies: [], campaigns: [], totalCount: 0 };
      }

      console.log('useInboxData: Fetching data for organization:', organizationId);

      // Calculate pagination range
      const from = (page - 1) * pageSize;
      const to = from + pageSize - 1;

      // Helper to fetch replies in batches (PostgREST default max is 1000 rows per request)
      const BATCH_SIZE = 1000;
      const fetchAllReplies = async () => {
        const selectFields = `
            id,
            lead_name,
            lead_email,
            company_name,
            subject,
            status,
            is_read,
            campaign_id,
            campaign_name,
            created_at,
            email_timestamp,
            property_id,
            property_name,
            assigned_to,
            assigned_sales_rep_id,
            notes,
            thread_id,
            country,
            detected_region,
            external_property_uuid,
            booking_url:instantly_data->enriched->>booking_url
          `;

        // If pageSize fits in a single batch, use simple range query
        if (pageSize <= BATCH_SIZE) {
          const result = await (supabase.from("replies") as any)
            .select(selectFields)
            .order("email_timestamp", { ascending: false, nullsFirst: false })
            .order("created_at", { ascending: false })
            .range(from, to);
          return result;
        }

        // For large datasets, fetch in batches
        const allData: any[] = [];
        let batchFrom = from;
        let hasMore = true;

        while (hasMore && batchFrom <= to) {
          const batchTo = Math.min(batchFrom + BATCH_SIZE - 1, to);
          const result = await (supabase.from("replies") as any)
            .select(selectFields)
            .order("email_timestamp", { ascending: false, nullsFirst: false })
            .order("created_at", { ascending: false })
            .range(batchFrom, batchTo);

          if (result.error) return result; // Return error immediately

          const batchData = result.data ?? [];
          allData.push(...batchData);

          hasMore = batchData.length === BATCH_SIZE;
          batchFrom = batchTo + 1;
        }

        return { data: allData, error: null };
      };

      // Fetch campaigns, replies (with batching), total count, unhandled count, profiles, sales reps, and properties in parallel
      const [campaignsResult, repliesResult, countResult, unhandledCountResult, profilesResult, salesRepsResult, propertiesResult] = await Promise.all([
        supabase
          .from("campaigns")
          .select("instantly_campaign_id, campaign_name")
          .eq("is_tracked", true),
        fetchAllReplies(),
        // Get total count for pagination
        supabase
          .from("replies")
          .select("id", { count: "exact", head: true }),
        // Get unhandled count (status = 'new') for the cat animation
        supabase
          .from("replies")
          .select("id", { count: "exact", head: true })
          .eq("status", "new"),
        supabase
          .from("profiles")
          .select("id, full_name, email"),
        supabase
          .from("sales_reps")
          .select("id, full_name, email"),
        supabase
          .from("Properties")
          .select('"Property UUID", is_top_property')
      ]);

      if (campaignsResult.error) {
        console.error('useInboxData: Failed to fetch campaigns:', campaignsResult.error);
        throw campaignsResult.error;
      }
      if (repliesResult.error) {
        console.error('useInboxData: Failed to fetch replies:', repliesResult.error);
        throw repliesResult.error;
      }
      if (profilesResult.error) {
        console.error('useInboxData: Failed to fetch profiles:', profilesResult.error);
        throw profilesResult.error;
      }
      if (salesRepsResult.error) {
        console.error('useInboxData: Failed to fetch sales reps:', salesRepsResult.error);
        throw salesRepsResult.error;
      }
      if (propertiesResult.error) {
        console.error('useInboxData: Failed to fetch properties:', propertiesResult.error);
        throw propertiesResult.error;
      }

      const replyCount = repliesResult.data?.length ?? 0;
      const campaignCount = campaignsResult.data?.length ?? 0;
      const totalCount = countResult.count ?? 0;
      const unhandledCount = unhandledCountResult.count ?? 0;
      console.log(`useInboxData: Successfully fetched ${replyCount} replies (page ${page}), ${totalCount} total, ${unhandledCount} unhandled, ${campaignCount} campaigns`);

      const campaignList = (campaignsResult.data ?? []).map(c => ({
        id: c.instantly_campaign_id ?? '',
        name: c.campaign_name ?? 'Unnamed Campaign'
      }));

      const trackedCampaignIds = new Set(campaignList.map(c => c.id));

      // Build analysts list from profiles that have assigned replies
      const analysts: Analyst[] = (profilesResult.data ?? [])
        .filter(p => p.full_name) // Only include profiles with names
        .map(p => ({ id: p.id, full_name: p.full_name ?? null, email: p.email ?? '' }));

      const profilesMap = new Map(
        (profilesResult.data ?? []).map(p => [p.id, p])
      );
      const salesRepsMap = new Map(
        (salesRepsResult.data ?? []).map(s => [s.id, s])
      );
      const propertiesMap = new Map(
        (propertiesResult.data ?? []).map((p: any) => [p['Property UUID'], p.is_top_property ?? null])
      );

      const campaignNameMap = new Map(
        campaignList.map(c => [c.id, c.name])
      );

      const replies = (repliesResult.data ?? [])
        .map((reply: any) => {
          const assignedUser = reply.assigned_to ? profilesMap.get(reply.assigned_to) : null;
          const assignedSalesRep = reply.assigned_sales_rep_id ? salesRepsMap.get(reply.assigned_sales_rep_id) : null;
          const isTopProperty = reply.property_id ? (propertiesMap.get(reply.property_id) ?? null) : null;
          
          return {
            ...reply,
            campaign_name: campaignNameMap.get(reply.campaign_id) ?? reply.campaign_name ?? null,
            assigned_user_name: assignedUser?.full_name ?? assignedUser?.email ?? null,
            assigned_sales_rep_id: assignedSalesRep?.id ?? null,
            assigned_sales_rep_name: assignedSalesRep?.full_name ?? assignedSalesRep?.email ?? null,
            is_top_property: isTopProperty
          };
        });

      return { replies, campaigns: campaignList, analysts, totalCount, unhandledCount };
    },
    enabled: !!organizationId,
    staleTime: 2 * 60 * 1000, // 2 minutes
    refetchInterval: pollingInterval === false ? false : pollingInterval, // Smart polling
    refetchOnWindowFocus: true,
    retry: 3,
    retryDelay: (attemptIndex) => Math.min(1000 * 2 ** attemptIndex, 30000),
    meta: {
      errorMessage: 'Failed to load inbox data. Please try refreshing the page.'
    }
  });

  // Set up realtime subscription for incremental cache updates
  useEffect(() => {
    if (!organizationId) return;

    const channel = supabase
      .channel('inbox-realtime')
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'replies'
        },
        (payload) => {
          console.log('Reply change detected:', payload);
          
          // Increment pending updates counter
          setPendingUpdates(prev => prev + 1);

          // Use incremental cache updates instead of full invalidation
          const eventType = payload.eventType;
          
          if (eventType === 'INSERT' && payload.new) {
            // Add new reply to cache
            queryClient.setQueryData(
              ["inbox-replies", organizationId],
              (oldData: { replies: Reply[]; campaigns: Campaign[]; analysts?: Analyst[] } | undefined) => {
                if (!oldData) return oldData;
                return {
                  ...oldData,
                  replies: [payload.new as Reply, ...oldData.replies]
                };
              }
            );
          } else if (eventType === 'UPDATE' && payload.new) {
            // Update existing reply in cache
            // Extract booking_url from instantly_data since realtime doesn't include our computed alias
            const newData = payload.new as any;
            const bookingUrlFromPayload = newData?.instantly_data?.enriched?.booking_url ?? undefined;
            queryClient.setQueryData(
              ["inbox-replies", organizationId],
              (oldData: { replies: Reply[]; campaigns: Campaign[]; analysts?: Analyst[] } | undefined) => {
                if (!oldData) return oldData;
                return {
                  ...oldData,
                  replies: oldData.replies.map((r: Reply) =>
                    r.id === newData?.id
                      ? {
                          ...r,
                          ...newData,
                          // Preserve or update booking_url from enriched data
                          booking_url: bookingUrlFromPayload !== undefined ? bookingUrlFromPayload : r.booking_url,
                        }
                      : r
                  )
                };
              }
            );
          } else if (eventType === 'DELETE' && payload.old) {
            // Remove deleted reply from cache
            const oldData = payload.old as any;
            queryClient.setQueryData(
              ["inbox-replies", organizationId],
              (cachedData: { replies: Reply[]; campaigns: Campaign[]; analysts?: Analyst[] } | undefined) => {
                if (!cachedData) return cachedData;
                return {
                  ...cachedData,
                  replies: cachedData.replies.filter((r: Reply) => r.id !== oldData?.id)
                };
              }
            );
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [organizationId, queryClient]);

  const clearPendingUpdates = () => {
    setPendingUpdates(0);
  };

  interface InboxDataReturn {
    replies: Reply[];
    campaigns: Campaign[];
    analysts: Analyst[];
    totalCount: number;
    unhandledCount: number;
    isLoading: boolean;
    error: Error | null;
    refetch: () => void;
    pendingUpdates: number;
    clearPendingUpdates: () => void;
    lastUpdated?: number;
    isFetching: boolean;
  }

  return {
    replies: repliesQuery.data?.replies ?? [],
    campaigns: repliesQuery.data?.campaigns ?? [],
    analysts: repliesQuery.data?.analysts ?? [],
    totalCount: repliesQuery.data?.totalCount ?? 0,
    unhandledCount: repliesQuery.data?.unhandledCount ?? 0,
    isLoading: repliesQuery.isLoading,
    error: repliesQuery.error ?? null,
    refetch: repliesQuery.refetch,
    pendingUpdates,
    clearPendingUpdates,
    lastUpdated: repliesQuery.dataUpdatedAt,
    isFetching: repliesQuery.isFetching,
  } as InboxDataReturn;
};
