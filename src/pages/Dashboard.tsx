import { useState, useEffect, useMemo } from "react";
import { AppLayout } from "@/components/layout/AppLayout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Inbox, Mail, MousePointerClick, TrendingUp, CheckCircle, Loader2, XCircle, Building2, Bot, Users, CalendarIcon, Trophy, Zap, Target, Activity } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { AnalyticsCharts } from "@/components/dashboard/AnalyticsCharts";
import { JSSAnalytics } from "@/components/dashboard/JSSAnalytics";
import { RejectionsByCountry } from "@/components/dashboard/RejectionsByCountry";
import { StatisticDetailDialog } from "@/components/dashboard/StatisticDetailDialog";
import { WeeklyRejectionRateChart } from "@/components/dashboard/WeeklyRejectionRateChart";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { DateRangePicker } from "@/components/ui/date-range-picker";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import { useDashboardData } from "@/hooks/useDashboardData";
import { RefreshIndicator } from "@/components/shared/RefreshIndicator";
import { getCountryFlag, getCountryName, getCountryCodeNormalized } from "@/lib/countryMapping";
import { 
  formatDateCET, 
  isDateOnOrAfterCET, 
  isDateOnOrBeforeCET,
  getMondayOfCurrentWeekCET,
  getDaysAgoCET,
  getTodayCET,
  createDateAtNoonCET
} from "@/lib/dateUtils";

interface Campaign {
  id: string;
  campaign_name: string;
  is_tracked: boolean;
  instantly_campaign_id: string;
}

interface Reply {
  id: string;
  status: string;
  lead_email: string;
  campaign_id: string;
  created_at: string;
  email_timestamp: string | null;
  assigned_at: string | null;
  assigned_to: string | null;
  body: string | null;
  property_id: string | null;
}

interface ActionLog {
  id: string;
  reply_id: string;
  action_type: string;
  performed_by: string;
  performed_at: string;
  additional_data: any;
}

interface Profile {
  id: string;
  full_name: string | null;
  email: string;
}

interface Property {
  "Property UUID": string;
  "Property Name": string | null;
  "Property Country": string | null;
  "Status": string | null;
  "Property URL": string | null;
  "Photo URL 1": string | null;
}

const Dashboard = () => {
  const { user, userOrgId } = useAuth();
  
  // Filter states - default to last 7 days
  const [selectedAnalyst, setSelectedAnalyst] = useState<string>("all");
  const [selectedCampaign, setSelectedCampaign] = useState<string>("all");
  const [isDefaultDateRange, setIsDefaultDateRange] = useState<boolean>(true);
  const [dateFrom, setDateFrom] = useState<Date | undefined>(() => {
    // Default to Monday of current week in CET
    return getMondayOfCurrentWeekCET();
  });
  const [dateTo, setDateTo] = useState<Date | undefined>(undefined);

  // Dialog state for statistic details
  const [statisticDialogOpen, setStatisticDialogOpen] = useState(false);
  const [selectedStatistic, setSelectedStatistic] = useState<{
    type: string;
    title: string;
  } | null>(null);

  // Use React Query hook with caching (batch loading handled in hook)
  const {
    replies,
    trackedCampaigns,
    campaigns,
    profiles,
    actionLogs,
    properties,
    handledLeadsLive,
    isLoading: loading,
    isError,
    error,
    invalidateDashboard,
    lastUpdated,
    isFetching,
  } = useDashboardData(
    userOrgId,
    {
      analyst: selectedAnalyst,
      campaign: selectedCampaign,
      dateFrom,
      dateTo,
    },
    !!user && !!userOrgId
  );

  // Auth is now handled by AuthContext and ProtectedRoute

  // Show error toast if query fails
  useEffect(() => {
    if (isError && error) {
      toast.error("Failed to load dashboard data");
      console.error("Dashboard data error:", error);
    }
  }, [isError, error]);

  // No need for additional filtering - backend and React Query handle it
  const filteredReplies = replies;

  // Memoize filtered action logs
  const filteredActionLogs = useMemo(() => {
    const filteredReplyIds = new Set(filteredReplies.map(r => r.id));
    return actionLogs.filter(log => filteredReplyIds.has(log.reply_id));
  }, [actionLogs, filteredReplies]);

  // Memoize statistics calculations
  const statistics = useMemo(() => {
    const totalLeads = new Set(filteredReplies.map(r => r.lead_email)).size;
    const totalReplies = filteredReplies.length;

    // Get skipped reply IDs to exclude from assigned count
    const skippedReplyIds = new Set(
      filteredActionLogs
        .filter(log => log.action_type === 'skipped' || log.action_type === 'skip')
        .map(log => log.reply_id)
    );

    // Get already_on_aloha reply IDs
    const alreadyOnAlohaReplyIds = new Set(
      filteredActionLogs
        .filter(log => log.action_type === 'already_on_aloha')
        .map(log => log.reply_id)
    );

    const handledByAnalystsCount = filteredReplies.filter(r =>
      (r.status === "assigned" || r.status === "done") && !skippedReplyIds.has(r.id)
    ).length;

    const rejectedCount = filteredReplies.filter(r => r.status === 'rejected').length;

    const notInterestedCount = filteredActionLogs.filter(log =>
      log.action_type === 'skipped' || log.action_type === 'skip'
    ).length;

    const sentToSalesCount = filteredReplies.filter(r => r.status === 'sent_to_sales').length;

    const alreadyLiveCount = filteredActionLogs.filter(log =>
      log.action_type === 'already_on_aloha'
    ).length;

    const autoresponderCount = filteredReplies.filter(r => r.status === 'autoresponder').length;

    const notHandledCount = filteredReplies.filter(r => r.status === 'new').length;

    // Calculate percentages
    const getPercentage = (count: number) => {
      return totalReplies > 0 ? ((count / totalReplies) * 100).toFixed(1) : "0.0";
    };

    // Calculate actionable replies (excluding autoresponders and already_on_aloha)
    const actionableReplies = totalReplies - autoresponderCount - alreadyLiveCount;

    // Calculate acceptance rate (self-assigned + sent_to_sales) / (actionable decisive replies)
    const decisiveReplies = handledByAnalystsCount + sentToSalesCount + rejectedCount + notInterestedCount;
    const acceptedCount = handledByAnalystsCount + sentToSalesCount;
    const acceptanceRate = decisiveReplies > 0
      ? ((acceptedCount / decisiveReplies) * 100).toFixed(1)
      : "0.0";

    // Calculate reply velocity (replies per day)
    let replyVelocity = 0;
    if (filteredReplies.length > 0) {
      const dates = filteredReplies
        .map(r => new Date(r.email_timestamp || r.created_at).getTime())
        .filter(d => !isNaN(d));
      if (dates.length > 0) {
        const minDate = Math.min(...dates);
        const maxDate = Math.max(...dates);
        const daysDiff = Math.max(1, Math.ceil((maxDate - minDate) / (1000 * 60 * 60 * 24)));
        replyVelocity = filteredReplies.length / daysDiff;
      }
    }

    return {
      totalLeads,
      totalReplies,
      handledByAnalystsCount,
      rejectedCount,
      notInterestedCount,
      sentToSalesCount,
      alreadyLiveCount,
      autoresponderCount,
      notHandledCount,
      actionableReplies,
      acceptanceRate,
      replyVelocity,
      getPercentage
    };
  }, [filteredReplies, filteredActionLogs]);
  
  // Calculate reply rate per campaign
  const getCampaignStats = (campaignId: string) => {
    const campaignReplies = replies.filter(r => r.campaign_id === campaignId);
    const campaignReplyIds = new Set(campaignReplies.map(r => r.id));
    const campaignSkippedIds = new Set(
      actionLogs
        .filter(log => (log.action_type === 'skipped' || log.action_type === 'skip') && campaignReplyIds.has(log.reply_id))
        .map(log => log.reply_id)
    );
    const campaignAlreadyOnAloha = actionLogs.filter(log => 
      log.action_type === 'already_on_aloha' && campaignReplyIds.has(log.reply_id)
    ).length;
    
    return {
      total: campaignReplies.length,
      new: campaignReplies.filter(r => r.status === "new").length,
      assigned: campaignReplies.filter(r => (r.status === "assigned") && !campaignSkippedIds.has(r.id)).length,
      done: campaignReplies.filter(r => (r.status === "done") && !campaignSkippedIds.has(r.id)).length,
      sent_to_sales: campaignReplies.filter(r => r.status === "sent_to_sales").length,
      rejected: campaignReplies.filter(r => r.status === "rejected").length,
      autoresponder: campaignReplies.filter(r => r.status === "autoresponder").length,
      lead_not_interested: campaignSkippedIds.size,
      already_on_aloha: campaignAlreadyOnAloha,
    };
  };

  const handleStatClick = (statType: string, statTitle: string) => {
    if (loading) return;
    setSelectedStatistic({ type: statType, title: statTitle });
    setStatisticDialogOpen(true);
  };

  // Total live count - unfiltered (all currently live properties)
  const totalLiveCount = handledLeadsLive.length;

  // Went live in period - filtered by date range using went_live_at (CET-aware)
  const wentLiveInPeriod = useMemo(() => {
    return handledLeadsLive.filter(lead => {
      if (!lead.went_live_at) return false;
      // Use CET-aware date comparison to avoid timezone issues
      if (dateFrom && !isDateOnOrAfterCET(lead.went_live_at, dateFrom)) return false;
      if (dateTo && !isDateOnOrBeforeCET(lead.went_live_at, dateTo)) return false;
      return true;
    });
  }, [handledLeadsLive, dateFrom, dateTo]);

  const wentLiveInPeriodCount = wentLiveInPeriod.length;

  // Group live properties by country (normalized to 2-letter codes)
  const liveByCountry = useMemo(() => {
    const countryMap = new Map<string, number>();
    handledLeadsLive.forEach(lead => {
      const normalizedCode = getCountryCodeNormalized(lead.country_override)?.toLowerCase() || 'unknown';
      countryMap.set(normalizedCode, (countryMap.get(normalizedCode) || 0) + 1);
    });
    return Array.from(countryMap.entries())
      .sort((a, b) => b[1] - a[1]);
  }, [handledLeadsLive]);

  // Group went live this period by country (normalized to 2-letter codes)
  const wentLiveByCountry = useMemo(() => {
    const countryMap = new Map<string, number>();
    wentLiveInPeriod.forEach(lead => {
      const normalizedCode = getCountryCodeNormalized(lead.country_override)?.toLowerCase() || 'unknown';
      countryMap.set(normalizedCode, (countryMap.get(normalizedCode) || 0) + 1);
    });
    return Array.from(countryMap.entries())
      .sort((a, b) => b[1] - a[1]);
  }, [wentLiveInPeriod]);

  // Hero stats - prominent green cards at the top
  const heroStats = [
    {
      type: "total_live",
      title: "Total Live Properties",
      value: loading ? "-" : totalLiveCount.toString(),
      icon: Building2,
      description: "Currently live on platform",
      countryBreakdown: liveByCountry
    },
    {
      type: "went_live",
      title: "Went Live This Period",
      value: loading ? "-" : wentLiveInPeriodCount.toString(),
      icon: Trophy,
      description: "Converted to live in selected date range",
      countryBreakdown: wentLiveByCountry
    }
  ];

  // Regular stats
  const stats = [
    {
      type: "not_handled",
      title: "Pending",
      value: loading ? "-" : statistics.notHandledCount.toString(),
      percentage: loading ? "-" : statistics.getPercentage(statistics.notHandledCount) + "%",
      icon: Inbox,
      description: "Awaiting analyst review",
      gradient: "gradient-warning"
    },
    {
      type: "handled",
      title: "Self Assigned",
      value: loading ? "-" : statistics.handledByAnalystsCount.toString(),
      percentage: loading ? "-" : statistics.getPercentage(statistics.handledByAnalystsCount) + "%",
      icon: CheckCircle,
      description: "Leads being worked on",
      gradient: "gradient-success"
    },
    {
      type: "rejected",
      title: "Rejected",
      value: loading ? "-" : statistics.rejectedCount.toString(),
      percentage: loading ? "-" : statistics.getPercentage(statistics.rejectedCount) + "%",
      icon: XCircle,
      description: "Property doesn't meet criteria",
      gradient: "gradient-danger"
    },
    {
      type: "not_interested",
      title: "Lead Not Interested",
      value: loading ? "-" : statistics.notInterestedCount.toString(),
      percentage: loading ? "-" : statistics.getPercentage(statistics.notInterestedCount) + "%",
      icon: MousePointerClick,
      description: "Lead declined or unsubscribed",
      gradient: "gradient-warning"
    },
    {
      type: "sent_to_sales",
      title: "Sent to Sales",
      value: loading ? "-" : statistics.sentToSalesCount.toString(),
      percentage: loading ? "-" : statistics.getPercentage(statistics.sentToSalesCount) + "%",
      icon: Users,
      description: "Escalated for closing",
      gradient: "gradient-primary"
    },
    {
      type: "already_live",
      title: "Already Live",
      value: loading ? "-" : statistics.alreadyLiveCount.toString(),
      percentage: loading ? "-" : statistics.getPercentage(statistics.alreadyLiveCount) + "%",
      icon: Building2,
      description: "Was on platform before outreach",
      gradient: "gradient-info"
    },
    {
      type: "autoresponder",
      title: "Auto-Reply",
      value: loading ? "-" : statistics.autoresponderCount.toString(),
      percentage: loading ? "-" : statistics.getPercentage(statistics.autoresponderCount) + "%",
      icon: Bot,
      description: "OOO, bounce, or automated",
      gradient: "gradient-muted"
    }
  ];

  // Get active analysts
  const activeAnalysts = profiles.filter(p => 
    filteredReplies.some(r => r.assigned_to === p.id)
  );

  return (
    <AppLayout>
      <div className="space-y-6">
        <div className="flex items-start justify-between">
          <div>
            <h1 className="text-3xl font-bold">Dashboard</h1>
            <p className="text-muted-foreground">Campaign performance overview</p>
          </div>
          <RefreshIndicator
            lastUpdated={lastUpdated}
            onRefresh={() => invalidateDashboard()}
            isRefreshing={isFetching}
          />
        </div>

        {/* Filters */}
        <Card>
          <CardHeader>
            <CardTitle>Filters</CardTitle>
          </CardHeader>
          <CardContent>
            {/* Preset Date Range Buttons */}
            <div className="flex flex-wrap gap-2 mb-4 pb-4 border-b">
              <Button
                variant={!dateFrom && !dateTo ? "default" : "outline"}
                size="sm"
                onClick={() => {
                  setDateFrom(undefined);
                  setDateTo(undefined);
                  setIsDefaultDateRange(false);
                }}
              >
                All Time
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setDateFrom(getDaysAgoCET(7));
                  setDateTo(undefined);
                  setIsDefaultDateRange(false);
                }}
              >
                Last 7 Days
              </Button>
              <Button
                variant={isDefaultDateRange ? "default" : "outline"}
                size="sm"
                onClick={() => {
                  setDateFrom(getMondayOfCurrentWeekCET());
                  setDateTo(undefined);
                  setIsDefaultDateRange(true);
                }}
              >
                Current Week
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  const { year, month, day, dayOfWeek } = getTodayCET();
                  const daysToMonday = dayOfWeek === 0 ? 6 : dayOfWeek - 1;
                  // Get Monday of LAST week in CET
                  const lastMonday = createDateAtNoonCET(year, month, day - daysToMonday - 7);
                  // Get Sunday of last week (end of last week) in CET
                  const lastSunday = createDateAtNoonCET(year, month, day - daysToMonday - 1);
                  setDateFrom(lastMonday);
                  setDateTo(lastSunday);
                  setIsDefaultDateRange(false);
                }}
              >
                Last Week
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setDateFrom(getDaysAgoCET(30));
                  setDateTo(undefined);
                  setIsDefaultDateRange(false);
                }}
              >
                Last 30 Days
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setDateFrom(getDaysAgoCET(90));
                  setDateTo(undefined);
                  setIsDefaultDateRange(false);
                }}
              >
                Last 90 Days
              </Button>
            </div>

            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
              {/* Analyst Filter */}
              <div className="space-y-2">
                <label className="text-sm font-medium">Analyst</label>
                <Select value={selectedAnalyst} onValueChange={setSelectedAnalyst}>
                  <SelectTrigger>
                    <SelectValue placeholder="All analysts" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Analysts</SelectItem>
                    {activeAnalysts.map(rep => (
                      <SelectItem key={rep.id} value={rep.id}>
                        {rep.full_name || rep.email}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {/* Campaign Filter */}
              <div className="space-y-2">
                <label className="text-sm font-medium">Campaign</label>
                <Select value={selectedCampaign} onValueChange={setSelectedCampaign}>
                  <SelectTrigger>
                    <SelectValue placeholder="All campaigns" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Campaigns</SelectItem>
                    {campaigns.map(campaign => (
                      <SelectItem key={campaign.id} value={campaign.instantly_campaign_id}>
                        {campaign.campaign_name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {/* Date Range Filter */}
              <div className="space-y-2">
                <label className="text-sm font-medium">Date Range</label>
                <DateRangePicker
                  dateFrom={dateFrom}
                  dateTo={dateTo}
                  onRangeChange={(from, to) => {
                    setDateFrom(from);
                    setDateTo(to);
                    setIsDefaultDateRange(false);
                  }}
                  placeholder="Select date range"
                />
              </div>
            </div>

            {/* Clear Filters Button */}
            {(selectedAnalyst !== "all" || selectedCampaign !== "all" || dateFrom || dateTo) && (
              <div className="mt-4">
                <Button
                  variant="outline"
                  onClick={() => {
                    setSelectedAnalyst("all");
                    setSelectedCampaign("all");
                    const sevenDaysAgo = new Date();
                    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
                    sevenDaysAgo.setHours(0, 0, 0, 0);
                    setDateFrom(sevenDaysAgo);
                    setDateTo(undefined);
                    setIsDefaultDateRange(true);
                  }}
                >
                  Clear Filters
                </Button>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Hero Stats - Live Properties */}
        <div className="grid gap-6 md:grid-cols-2">
          {heroStats.map((stat) => (
            <Card 
              key={stat.title} 
              className={cn(
                "gradient-success shadow-elegant hover:shadow-lg transition-all",
                !loading && "cursor-pointer hover:scale-[1.02]"
              )}
              onClick={() => handleStatClick(stat.type, stat.title)}
            >
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-lg font-medium text-white">
                  {stat.title}
                </CardTitle>
                <div className="p-3 rounded-lg bg-white/20">
                  <stat.icon className="h-6 w-6 text-white" />
                </div>
              </CardHeader>
              <CardContent>
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <div className="text-4xl font-bold text-white">{stat.value}</div>
                    <p className="text-sm text-white/80 mt-1">{stat.description}</p>
                  </div>
                  {/* Country breakdown */}
                  {!loading && stat.countryBreakdown && stat.countryBreakdown.length > 0 && (
                    <div className="flex flex-wrap gap-2 justify-end max-w-[220px]">
                      {stat.countryBreakdown.map(([country, count]) => {
                        const flag = getCountryFlag(country);
                        return (
                          <div 
                            key={country} 
                            className="flex items-center gap-1.5 bg-white rounded-full px-2.5 py-1 shadow-sm"
                            title={getCountryName(country)}
                          >
                            {flag ? (
                              <span className="text-base">{flag}</span>
                            ) : (
                              <span className="text-xs font-bold text-gray-600 uppercase">{country.slice(0, 2)}</span>
                            )}
                            <span className="text-xs font-bold text-gray-700">{count}</span>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
                {!loading && (
                  <p className="text-xs text-white/60 mt-3 font-medium">
                    Click to view details →
                  </p>
                )}
              </CardContent>
            </Card>
          ))}
        </div>

        {/* Key Metrics */}
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          <Card className="shadow-elegant border-l-4 border-l-blue-500">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Total Replies</CardTitle>
              <Mail className="h-4 w-4 text-blue-500" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{loading ? "-" : statistics.totalReplies}</div>
              <p className="text-xs text-muted-foreground">
                {loading ? "-" : `${statistics.totalLeads} unique leads`}
              </p>
            </CardContent>
          </Card>

          <Card className="shadow-elegant border-l-4 border-l-green-500">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Acceptance Rate</CardTitle>
              <Target className="h-4 w-4 text-green-500" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{loading ? "-" : `${statistics.acceptanceRate}%`}</div>
              <p className="text-xs text-muted-foreground">
                Of decisive actions
              </p>
            </CardContent>
          </Card>

          <Card className="shadow-elegant border-l-4 border-l-purple-500">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Reply Velocity</CardTitle>
              <Activity className="h-4 w-4 text-purple-500" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{loading ? "-" : statistics.replyVelocity.toFixed(1)}</div>
              <p className="text-xs text-muted-foreground">
                Replies per day
              </p>
            </CardContent>
          </Card>

          <Card className="shadow-elegant border-l-4 border-l-amber-500">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Conversion</CardTitle>
              <Zap className="h-4 w-4 text-amber-500" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">
                {loading ? "-" : statistics.handledByAnalystsCount > 0 && wentLiveInPeriodCount > 0
                  ? `${((wentLiveInPeriodCount / statistics.handledByAnalystsCount) * 100).toFixed(0)}%`
                  : "0%"}
              </div>
              <p className="text-xs text-muted-foreground">
                Self-assigned → Live
              </p>
            </CardContent>
          </Card>
        </div>

        {/* Stats Grid */}
        <div>
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-xl font-semibold">Reply Breakdown</h2>
            <div className="text-sm text-muted-foreground">
              {statistics.totalReplies - statistics.autoresponderCount - statistics.alreadyLiveCount} actionable
            </div>
          </div>
          <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            {stats.map((stat) => (
              <Card 
                key={stat.title} 
                className={cn(
                  "shadow-elegant hover:shadow-lg transition-all",
                  !loading && "cursor-pointer hover:scale-[1.02]"
                )}
                onClick={() => handleStatClick(stat.type, stat.title)}
              >
                <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                  <CardTitle className="text-sm font-medium">
                    {stat.title}
                  </CardTitle>
                  <div className={`p-2 rounded-lg ${stat.gradient}`}>
                    <stat.icon className="h-4 w-4 text-white" />
                  </div>
                </CardHeader>
                <CardContent>
                  <div className="flex items-baseline gap-2">
                    <div className="text-2xl font-bold">{stat.value}</div>
                    <div className="text-lg font-semibold text-muted-foreground">
                      {stat.percentage}
                    </div>
                  </div>
                  <p className="text-xs text-muted-foreground mt-1">
                    {stat.description}
                  </p>
                  {!loading && (
                    <p className="text-xs text-primary mt-2 font-medium">
                      Click to view details →
                    </p>
                  )}
                </CardContent>
              </Card>
            ))}
          </div>
        </div>

        {/* JSS Analytics */}
        {!loading && filteredReplies.length > 0 && (
          <div>
            <h2 className="text-xl font-semibold mb-4">Junior Sales Support Analytics</h2>
            <JSSAnalytics replies={filteredReplies} actionLogs={filteredActionLogs} profiles={profiles} />
          </div>
        )}

        {/* Rejections by Country */}
        {!loading && filteredReplies.length > 0 && (
          <div>
            <h2 className="text-xl font-semibold mb-4">Geographic Analysis</h2>
            <RejectionsByCountry replies={filteredReplies} properties={properties} campaigns={campaigns} />
          </div>
        )}

        {/* Analytics Charts */}
        {!loading && filteredReplies.length > 0 && (
          <div>
            <h2 className="text-xl font-semibold mb-4">Campaign Analytics</h2>
            <AnalyticsCharts replies={filteredReplies} campaigns={campaigns} dateFrom={dateFrom} dateTo={dateTo} />
          </div>
        )}

        {/* Weekly Rejection Rate Chart - All Time */}
        {!loading && userOrgId && (
          <div>
            <h2 className="text-xl font-semibold mb-4">Rejection Rate Trend</h2>
            <WeeklyRejectionRateChart organizationId={userOrgId} />
          </div>
        )}

        {/* Campaign Cards */}
        <div>
          <h2 className="text-xl font-semibold mb-4">Tracked Campaigns</h2>
          {loading ? (
            <Card>
              <CardContent className="pt-6">
                <div className="flex items-center justify-center py-8">
                  <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
                </div>
              </CardContent>
            </Card>
          ) : campaigns.length === 0 ? (
            <Card>
              <CardContent className="pt-6">
                <p className="text-center text-muted-foreground py-8">
                  No tracked campaigns. Go to Settings to enable campaign tracking.
                </p>
              </CardContent>
            </Card>
          ) : (
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {campaigns.map((campaign) => {
                const stats = getCampaignStats(campaign.instantly_campaign_id);
                return (
                  <Card key={campaign.id} className="shadow-elegant hover:shadow-lg transition-shadow">
                    <CardHeader>
                      <div className="flex items-start justify-between">
                        <div className="flex-1 min-w-0">
                          <CardTitle className="text-base truncate">
                            {campaign.campaign_name}
                          </CardTitle>
                        </div>
                        <Badge variant="secondary" className="shrink-0 ml-2">
                          Active
                        </Badge>
                      </div>
                    </CardHeader>
                    <CardContent>
                      <div className="space-y-2">
                        <div className="flex justify-between text-sm">
                          <span className="text-muted-foreground">Total:</span>
                          <span className="font-semibold">{stats.total}</span>
                        </div>
                        <div className="flex justify-between text-sm">
                          <span className="text-muted-foreground">New:</span>
                          <Badge variant="secondary">{stats.new}</Badge>
                        </div>
                        <div className="flex justify-between text-sm">
                          <span className="text-muted-foreground">Assigned:</span>
                          <Badge variant="default">{stats.assigned}</Badge>
                        </div>
                        <div className="flex justify-between text-sm">
                          <span className="text-muted-foreground">Done:</span>
                          <Badge className="bg-green-500 hover:bg-green-600">{stats.done}</Badge>
                        </div>
                        <div className="flex justify-between text-sm">
                          <span className="text-muted-foreground">Sent to Sales:</span>
                          <Badge className="bg-blue-500 hover:bg-blue-600">{stats.sent_to_sales}</Badge>
                        </div>
                        <div className="flex justify-between text-sm">
                          <span className="text-muted-foreground">Rejected:</span>
                          <Badge variant="destructive">{stats.rejected}</Badge>
                        </div>
                        <div className="flex justify-between text-sm">
                          <span className="text-muted-foreground">Auto-reply:</span>
                          <Badge variant="outline">{stats.autoresponder}</Badge>
                        </div>
                        <div className="flex justify-between text-sm">
                          <span className="text-muted-foreground">Lead Not Interested:</span>
                          <Badge className="bg-orange-500 hover:bg-orange-600">{stats.lead_not_interested}</Badge>
                        </div>
                        <div className="flex justify-between text-sm">
                          <span className="text-muted-foreground">Already on Aloha:</span>
                          <Badge className="bg-purple-500 hover:bg-purple-600">{stats.already_on_aloha}</Badge>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </div>

        {/* Statistic Detail Dialog */}
        {selectedStatistic && (
          <StatisticDetailDialog
            open={statisticDialogOpen}
            onClose={() => {
              setStatisticDialogOpen(false);
              setSelectedStatistic(null);
            }}
            statisticType={selectedStatistic.type}
            statisticTitle={selectedStatistic.title}
            replies={filteredReplies}
            properties={properties}
            actionLogs={filteredActionLogs}
            handledLeadsLive={handledLeadsLive}
            dateFrom={dateFrom}
            dateTo={dateTo}
          />
        )}
      </div>
    </AppLayout>
  );
};

export default Dashboard;
