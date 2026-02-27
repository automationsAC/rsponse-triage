import { useMemo } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ChartContainer, ChartTooltip, ChartTooltipContent } from "@/components/ui/chart";
import { LineChart, Line, BarChart, Bar, PieChart, Pie, Cell, XAxis, YAxis, CartesianGrid, ResponsiveContainer, Legend } from "recharts";
import { eachDayOfInterval, subDays } from "date-fns";
import { formatDateCET, getDateInCET, getMondayOfCurrentWeekCET } from "@/lib/dateUtils";

interface Reply {
  id: string;
  status: string;
  lead_email: string;
  campaign_id: string;
  created_at: string;
  email_timestamp: string | null;
}

interface Campaign {
  id: string;
  campaign_name: string;
  instantly_campaign_id: string;
}

interface AnalyticsChartsProps {
  replies: Reply[];
  campaigns: Campaign[];
  dateFrom?: Date;
  dateTo?: Date;
}

export function AnalyticsCharts({ replies, campaigns, dateFrom, dateTo }: AnalyticsChartsProps) {
  // Calculate date range for trend chart
  const today = new Date();
  const startDate = dateFrom || subDays(today, 6); // Default to last 7 days
  const endDate = dateTo || today;
  
  // Generate chart title based on date range using CET formatting
  const getChartTitle = () => {
    if (!dateFrom && !dateTo) {
      return "Replies Trend (Last 7 Days)";
    }
    if (dateFrom && !dateTo) {
      return `Replies Trend (${formatDateCET(dateFrom.toISOString(), "MMM dd, yyyy")} - Today)`;
    }
    if (dateFrom && dateTo) {
      return `Replies Trend (${formatDateCET(dateFrom.toISOString(), "MMM dd, yyyy")} - ${formatDateCET(dateTo.toISOString(), "MMM dd, yyyy")})`;
    }
    return "Replies Trend";
  };

  // Memoize trend data calculation with CET-aware date comparison
  const trendData = useMemo(() => {
    const days = eachDayOfInterval({ start: startDate, end: endDate });
    return days.map(date => {
      // Get the date string in CET for this iteration day
      const dateStrCET = getDateInCET(date);
      const count = replies.filter(r => {
        // Compare reply date in CET with the day's CET date
        const replyDateCET = getDateInCET(r.email_timestamp || r.created_at);
        return replyDateCET === dateStrCET;
      }).length;
      
      return {
        date: formatDateCET(date.toISOString(), "MMM dd, yyyy").split(",")[0].trim(), // "Jan 26"
        replies: count
      };
    });
  }, [replies, startDate, endDate]);

  // Memoize status data calculation
  const statusData = useMemo(() => {
    return [
      { 
        name: "Active", 
        value: replies.filter(r => r.status === "new" || r.status === "assigned").length, 
        color: "hsl(var(--chart-1))" 
      },
      { 
        name: "Sent to Sales", 
        value: replies.filter(r => r.status === "sent_to_sales" || r.status === "sales").length, 
        color: "hsl(var(--chart-2))" 
      },
      { 
        name: "Done/Handled", 
        value: replies.filter(r => r.status === "done").length, 
        color: "hsl(var(--chart-3))" 
      },
      { 
        name: "Rejected", 
        value: replies.filter(r => r.status === "rejected").length, 
        color: "hsl(var(--chart-4))" 
      },
      { 
        name: "Auto-responder", 
        value: replies.filter(r => r.status === "autoresponder").length, 
        color: "hsl(var(--chart-5))" 
      }
    ].filter(item => item.value > 0);
  }, [replies]);

  // Memoize campaign data calculation
  const campaignData = useMemo(() => {
    return campaigns
      .map(campaign => {
        const campaignReplies = replies.filter(r => r.campaign_id === campaign.instantly_campaign_id);
        return {
          name: campaign.campaign_name.length > 20 
            ? campaign.campaign_name.substring(0, 20) + "..." 
            : campaign.campaign_name,
          replies: campaignReplies.length,
          new: campaignReplies.filter(r => r.status === "new").length,
          assigned: campaignReplies.filter(r => r.status === "assigned").length,
          sent_to_sales: campaignReplies.filter(r => r.status === "sent_to_sales" || r.status === "sales").length,
          rejected: campaignReplies.filter(r => r.status === "rejected").length
        };
      })
      .sort((a, b) => b.replies - a.replies)
      .slice(0, 5);
  }, [replies, campaigns]);

  const chartConfig = {
    replies: {
      label: "Replies",
      color: "hsl(var(--chart-1))"
    },
    new: {
      label: "New",
      color: "hsl(var(--chart-1))"
    },
    assigned: {
      label: "Assigned",
      color: "hsl(var(--chart-2))"
    },
    sent_to_sales: {
      label: "Sent to Sales",
      color: "hsl(var(--chart-3))"
    },
    rejected: {
      label: "Rejected",
      color: "hsl(var(--chart-4))"
    }
  };

  return (
    <div className="grid gap-6 md:grid-cols-2">
      {/* Replies Trend Chart */}
      <Card className="col-span-full shadow-elegant">
        <CardHeader>
          <CardTitle>{getChartTitle()}</CardTitle>
        </CardHeader>
        <CardContent>
          <ChartContainer config={chartConfig} className="h-[300px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={trendData} margin={{ top: 5, right: 10, left: 10, bottom: 5 }}>
                <CartesianGrid strokeDasharray="3 3" className="stroke-muted" />
                <XAxis 
                  dataKey="date" 
                  className="text-xs"
                  tick={{ fill: "hsl(var(--muted-foreground))" }}
                />
                <YAxis 
                  className="text-xs"
                  tick={{ fill: "hsl(var(--muted-foreground))" }}
                />
                <ChartTooltip content={<ChartTooltipContent />} />
                <Line 
                  type="monotone" 
                  dataKey="replies" 
                  stroke="hsl(var(--chart-1))" 
                  strokeWidth={2}
                  dot={{ fill: "hsl(var(--chart-1))", r: 4 }}
                  activeDot={{ r: 6 }}
                />
              </LineChart>
            </ResponsiveContainer>
          </ChartContainer>
        </CardContent>
      </Card>

      {/* Status Distribution Chart */}
      <Card className="shadow-elegant">
        <CardHeader>
          <CardTitle>Status Distribution</CardTitle>
        </CardHeader>
        <CardContent>
          <ChartContainer config={chartConfig} className="h-[300px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={statusData}
                  cx="50%"
                  cy="50%"
                  labelLine={false}
                  label={({ name, percent }) => `${name}: ${(percent * 100).toFixed(0)}%`}
                  outerRadius={80}
                  fill="hsl(var(--chart-1))"
                  dataKey="value"
                >
                  {statusData.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={entry.color} />
                  ))}
                </Pie>
                <ChartTooltip content={<ChartTooltipContent />} />
              </PieChart>
            </ResponsiveContainer>
          </ChartContainer>
        </CardContent>
      </Card>

      {/* Campaign Performance Chart */}
      <Card className="shadow-elegant">
        <CardHeader>
          <CardTitle>Top Campaigns Performance</CardTitle>
        </CardHeader>
        <CardContent>
          <ChartContainer config={chartConfig} className="h-[300px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={campaignData} margin={{ top: 5, right: 10, left: 10, bottom: 5 }}>
                <CartesianGrid strokeDasharray="3 3" className="stroke-muted" />
                <XAxis 
                  dataKey="name" 
                  className="text-xs"
                  tick={{ fill: "hsl(var(--muted-foreground))" }}
                  angle={-45}
                  textAnchor="end"
                  height={80}
                />
                <YAxis 
                  className="text-xs"
                  tick={{ fill: "hsl(var(--muted-foreground))" }}
                />
                <ChartTooltip content={<ChartTooltipContent />} />
                <Legend wrapperStyle={{ paddingTop: "20px" }} />
                <Bar dataKey="new" fill="hsl(var(--chart-1))" name="New" />
                <Bar dataKey="assigned" fill="hsl(var(--chart-2))" name="Assigned" />
                <Bar dataKey="sent_to_sales" fill="hsl(var(--chart-3))" name="Sent to Sales" />
                <Bar dataKey="rejected" fill="hsl(var(--chart-4))" name="Rejected" />
              </BarChart>
            </ResponsiveContainer>
          </ChartContainer>
        </CardContent>
      </Card>
    </div>
  );
}
