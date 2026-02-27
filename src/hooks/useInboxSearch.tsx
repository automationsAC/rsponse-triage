import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Reply } from "./useInboxData";

interface SearchParams {
  search: string;
  organizationId: string | null;
  analyst?: string;
  campaign?: string;
  status?: string;
  dateFrom?: Date;
  dateTo?: Date;
}

interface SearchResult {
  replies: Reply[];
  totalCount: number;
  page: number;
  limit: number;
  totalPages: number;
  queryTime: number;
}

export const useInboxSearch = (params: SearchParams) => {
  const { search, organizationId, analyst, campaign, status, dateFrom, dateTo } = params;
  
  // Only enable server-side search when there's a search query with 2+ characters
  const shouldSearch = search.trim().length >= 2 && !!organizationId;

  return useQuery<SearchResult>({
    queryKey: ["inbox-search", organizationId, search, analyst, campaign, status, dateFrom?.toISOString(), dateTo?.toISOString()],
    queryFn: async () => {
      if (!organizationId || !search.trim()) {
        return { replies: [], totalCount: 0, page: 1, limit: 500, totalPages: 0, queryTime: 0 };
      }

      const { data: sessionData } = await supabase.auth.getSession();
      const accessToken = sessionData?.session?.access_token;

      if (!accessToken) {
        throw new Error("Not authenticated");
      }

      const response = await supabase.functions.invoke("get-filtered-replies", {
        body: {
          organizationId,
          search: search.trim(),
          analyst: analyst !== "all" ? analyst : undefined,
          campaign: campaign !== "all" ? campaign : undefined,
          status: status !== "all" ? status : undefined,
          dateFrom: dateFrom?.toISOString(),
          dateTo: dateTo?.toISOString(),
          page: 1,
          limit: 500, // Get more results for search
          includeFullData: true, // We need all the columns for Inbox display
        },
      });

      if (response.error) {
        console.error("Search error:", response.error);
        throw new Error(response.error.message || "Search failed");
      }

      const result = response.data as SearchResult;
      
      // The edge function returns minimal data, we need to enrich it
      // with the same fields useInboxData provides
      const enrichedReplies = (result.replies || []).map((reply: any) => ({
        ...reply,
        assigned_user_name: null, // Will be populated if needed
        assigned_sales_rep_name: null,
        is_top_property: null,
        booking_url: null, // Edge function doesn't return this yet
      }));

      return {
        ...result,
        replies: enrichedReplies,
      };
    },
    enabled: shouldSearch,
    staleTime: 30 * 1000, // 30 seconds - search results are fairly fresh
    retry: 2,
  });
};
