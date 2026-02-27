import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useEffect } from "react";

interface FilterParams {
  analyst?: string;
  campaign?: string;
  dateFrom?: Date;
  dateTo?: Date;
  limit?: number;
}

export const useDashboardData = (
  organizationId: string | null,
  filters: FilterParams,
  enabled: boolean = true
) => {
  const queryClient = useQueryClient();

  // Determine smart polling intervals based on filters
  const hasFilters = filters.analyst !== "all" || filters.campaign !== "all" || filters.dateFrom || filters.dateTo;
  const repliesPollingInterval = hasFilters ? 10 * 60 * 1000 : 3 * 60 * 1000; // 10 min filtered, 3 min default

  // Fetch filtered replies using edge function with batch loading
  const repliesQuery = useQuery({
    queryKey: ["dashboard-replies", organizationId, filters],
    queryFn: async () => {
      if (!organizationId) throw new Error("No organization ID");

      // First, get tracked campaigns
      const { data: trackedCampaigns } = await supabase
        .from("campaigns")
        .select("instantly_campaign_id, campaign_name, id")
        .eq("is_tracked", true)
        .eq("organization_id", organizationId);

      const trackedCampaignIds = trackedCampaigns?.map((c) => c.instantly_campaign_id) || [];

      if (trackedCampaignIds.length === 0) {
        return { replies: [], trackedCampaigns: [] };
      }

      // Fetch replies in batches to handle large datasets
      const BATCH_SIZE = 500; // Reduced to 500 to avoid edge function memory limits
      let allReplies: any[] = [];
      let page = 1;
      let hasMore = true;

      const filterBody = {
        organizationId,
        analyst: filters.analyst || "all",
        campaign: filters.campaign || "all",
        dateFrom: filters.dateFrom?.toISOString(),
        dateTo: filters.dateTo?.toISOString(),
        limit: BATCH_SIZE,
      };

      // Fetch first batch to get total pages
      const session = await supabase.auth.getSession();
      const firstBatch = await supabase.functions.invoke(
        "get-filtered-replies",
        {
          body: { ...filterBody, page: 1 },
          headers: {
            Authorization: `Bearer ${session.data.session?.access_token}`,
          },
        }
      );

      if (firstBatch.error) throw firstBatch.error;

      const firstBatchData = firstBatch.data?.replies || [];
      allReplies = [...firstBatchData];
      const totalPages = firstBatch.data?.totalPages || 1;

      // Fetch remaining pages in parallel (chunks of 3 to avoid overwhelming server)
      if (totalPages > 1) {
        for (let startPage = 2; startPage <= totalPages; startPage += 3) {
          const batchPromises = [];
          
          for (let p = startPage; p < startPage + 3 && p <= totalPages; p++) {
            batchPromises.push(
              supabase.functions.invoke("get-filtered-replies", {
                body: { ...filterBody, page: p },
                headers: {
                  Authorization: `Bearer ${session.data.session?.access_token}`,
                },
              })
            );
          }

          const batchResults = await Promise.all(batchPromises);
          
          for (const result of batchResults) {
            if (result.error) throw result.error;
            const batchData = result.data?.replies || [];
            allReplies = [...allReplies, ...batchData];
          }
        }
      }

      // Filter to only tracked campaigns
      const filteredReplies = allReplies.filter((r: any) =>
        trackedCampaignIds.includes(r.campaign_id)
      );

      return {
        replies: filteredReplies,
        trackedCampaigns: trackedCampaigns || [],
      };
    },
    enabled: enabled && !!organizationId,
    staleTime: 2 * 60 * 1000, // 2 minutes - fresher data for replies
    gcTime: 5 * 60 * 1000, // 5 minutes
    refetchInterval: repliesPollingInterval, // Smart polling based on filters
    refetchOnWindowFocus: true,
  });

  // Fetch campaigns
  const campaignsQuery = useQuery({
    queryKey: ["dashboard-campaigns", organizationId],
    queryFn: async () => {
      if (!organizationId) throw new Error("No organization ID");

      const { data, error } = await supabase
        .from("campaigns")
        .select("*")
        .eq("is_tracked", true)
        .eq("organization_id", organizationId)
        .order("campaign_name", { ascending: true });

      if (error) throw error;
      return data || [];
    },
    enabled: enabled && !!organizationId,
    staleTime: 10 * 60 * 1000, // 10 minutes - campaigns don't change often
    refetchInterval: 15 * 60 * 1000, // Refresh every 15 minutes
    refetchOnWindowFocus: true,
  });

  // Fetch profiles
  const profilesQuery = useQuery({
    queryKey: ["dashboard-profiles", organizationId],
    queryFn: async () => {
      if (!organizationId) throw new Error("No organization ID");

      const { data, error } = await supabase
        .from("profiles")
        .select("id, full_name, email")
        .eq("organization_id", organizationId);

      if (error) throw error;
      return data || [];
    },
    enabled: enabled && !!organizationId,
    staleTime: 15 * 60 * 1000, // 15 minutes - profiles rarely change
    refetchInterval: 15 * 60 * 1000,
    refetchOnWindowFocus: true,
  });

  // Fetch action logs
  const actionLogsQuery = useQuery({
    queryKey: ["dashboard-action-logs", organizationId],
    queryFn: async () => {
      if (!organizationId) throw new Error("No organization ID");

      const { data, error } = await supabase
        .from("action_logs")
        .select("*")
        .eq("organization_id", organizationId)
        .order("performed_at", { ascending: false })
        .limit(5000);

      if (error) throw error;
      return data || [];
    },
    enabled: enabled && !!organizationId,
    staleTime: 5 * 60 * 1000, // 5 minutes
    refetchInterval: 2 * 60 * 1000, // Most dynamic data - refresh every 2 minutes
    refetchOnWindowFocus: true,
  });

  // Fetch properties
  const propertiesQuery = useQuery({
    queryKey: ["dashboard-properties", organizationId],
    queryFn: async () => {
      if (!organizationId) throw new Error("No organization ID");

      const { data, error } = await supabase
        .from("Properties")
        .select('"Property UUID", "Property Country", "Property Name", "Status", "Property URL", "Photo URL 1"')
        .eq("organization_id", organizationId);

      if (error) throw error;
      return data || [];
    },
    enabled: enabled && !!organizationId,
    staleTime: 30 * 60 * 1000, // 30 minutes - properties change infrequently
    refetchInterval: 30 * 60 * 1000,
    refetchOnWindowFocus: true,
  });

  // Fetch handled leads for "Went Live" count
  const handledLeadsQuery = useQuery({
    queryKey: ["dashboard-handled-leads", organizationId],
    queryFn: async () => {
      if (!organizationId) throw new Error("No organization ID");

      const { data, error } = await supabase
        .from("handled_leads")
        .select("id, is_live, went_live_at, created_at, property_name, email_override, country_override, property_id")
        .eq("organization_id", organizationId)
        .eq("is_live", true);

      if (error) throw error;
      return data || [];
    },
    enabled: enabled && !!organizationId,
    staleTime: 5 * 60 * 1000, // 5 minutes
    refetchInterval: 5 * 60 * 1000,
    refetchOnWindowFocus: true,
  });

  // Set up realtime subscription for action logs (most critical for dashboard updates)
  useEffect(() => {
    if (!organizationId || !enabled) return;

    const channel = supabase
      .channel('dashboard-realtime')
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'action_logs',
          filter: `organization_id=eq.${organizationId}`
        },
        (payload) => {
          console.log('Action log change detected:', payload);
          // Invalidate action logs and replies to refresh stats
          queryClient.invalidateQueries({ queryKey: ["dashboard-action-logs"] });
          queryClient.invalidateQueries({ queryKey: ["dashboard-replies"] });
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [organizationId, enabled, queryClient]);

  // Invalidate all dashboard queries
  const invalidateDashboard = () => {
    queryClient.invalidateQueries({ queryKey: ["dashboard-replies"] });
    queryClient.invalidateQueries({ queryKey: ["dashboard-action-logs"] });
  };

  return {
    replies: repliesQuery.data?.replies || [],
    trackedCampaigns: repliesQuery.data?.trackedCampaigns || [],
    campaigns: campaignsQuery.data || [],
    profiles: profilesQuery.data || [],
    actionLogs: actionLogsQuery.data || [],
    properties: propertiesQuery.data || [],
    handledLeadsLive: handledLeadsQuery.data || [],
    isLoading:
      repliesQuery.isLoading ||
      campaignsQuery.isLoading ||
      profilesQuery.isLoading ||
      actionLogsQuery.isLoading ||
      propertiesQuery.isLoading,
    isError:
      repliesQuery.isError ||
      campaignsQuery.isError ||
      profilesQuery.isError ||
      actionLogsQuery.isError ||
      propertiesQuery.isError,
    error:
      repliesQuery.error ||
      campaignsQuery.error ||
      profilesQuery.error ||
      actionLogsQuery.error ||
      propertiesQuery.error,
    invalidateDashboard,
    lastUpdated: repliesQuery.dataUpdatedAt,
    isFetching: repliesQuery.isFetching || actionLogsQuery.isFetching,
  };
};
