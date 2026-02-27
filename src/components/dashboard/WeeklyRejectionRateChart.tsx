import { useMemo } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, BarChart, Line, ComposedChart } from "recharts";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Loader2 } from "lucide-react";
import { startOfWeek, format, parseISO } from "date-fns";

interface WeeklyRejectionRateChartProps {
  organizationId: string;
}

export function WeeklyRejectionRateChart({ organizationId }: WeeklyRejectionRateChartProps) {
  // Fetch ALL replies (all time) with just status and timestamp
  const { data: allReplies, isLoading } = useQuery({
    queryKey: ["all-time-replies-for-rejection", organizationId],
    queryFn: async () => {
      // Fetch in batches since there could be >1000
      let allData: { status: string; email_timestamp: string | null; created_at: string }[] = [];
      let from = 0;
      const batchSize = 1000;
      let hasMore = true;

      while (hasMore) {
        const { data, error } = await supabase
          .from("replies")
          .select("status, email_timestamp, created_at")
          .eq("organization_id", organizationId)
          .not("status", "eq", "new")
          .range(from, from + batchSize - 1);

        if (error) throw error;
        if (data) {
          allData = [...allData, ...data];
          hasMore = data.length === batchSize;
          from += batchSize;
        } else {
          hasMore = false;
        }
      }

      return allData;
    },
    staleTime: 10 * 60 * 1000,
    refetchInterval: 10 * 60 * 1000,
  });

  const chartData = useMemo(() => {
    if (!allReplies || allReplies.length === 0) return [];

    // Group by week (Monday start)
    const weekMap = new Map<string, { total: number; rejected: number }>();

    allReplies.forEach((reply) => {
      // Skip autoresponders from the calculation
      if (reply.status === "autoresponder") return;

      const dateStr = reply.email_timestamp || reply.created_at;
      if (!dateStr) return;

      const date = parseISO(dateStr);
      const weekStart = startOfWeek(date, { weekStartsOn: 1 }); // Monday
      const weekKey = format(weekStart, "yyyy-MM-dd");

      const current = weekMap.get(weekKey) || { total: 0, rejected: 0 };
      current.total += 1;
      if (reply.status === "rejected") {
        current.rejected += 1;
      }
      weekMap.set(weekKey, current);
    });

    // Sort by week, filter from 13 Oct 2025, and format
    const sorted = Array.from(weekMap.entries())
      .sort((a, b) => a[0].localeCompare(b[0]))
      .filter(([weekKey]) => weekKey >= "2025-10-13")
      .map(([weekKey, stats]) => ({
        week: format(parseISO(weekKey), "dd MMM"),
        weekFull: format(parseISO(weekKey), "dd MMM yyyy"),
        total: stats.total,
        rejected: stats.rejected,
        rejectionRate: stats.total > 0 ? Math.round((stats.rejected / stats.total) * 100) : 0,
      }));

    // 4-week moving average
    const windowSize = 4;
    return sorted.map((item, i) => {
      const start = Math.max(0, i - windowSize + 1);
      const window = sorted.slice(start, i + 1);
      const avg = Math.round(window.reduce((sum, d) => sum + d.rejectionRate, 0) / window.length);
      return { ...item, trend: avg };
    });
  }, [allReplies]);

  if (isLoading) {
    return (
      <Card>
        <CardContent className="pt-6">
          <div className="flex items-center justify-center py-8">
            <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
          </div>
        </CardContent>
      </Card>
    );
  }

  if (!chartData.length) return null;

  const avgRate = chartData.length > 0
    ? Math.round(chartData.reduce((sum, d) => sum + d.rejectionRate, 0) / chartData.length)
    : 0;

  return (
    <Card className="shadow-elegant">
      <CardHeader>
        <div className="flex items-center justify-between">
          <CardTitle className="text-base">Weekly Rejection Rate (All Time)</CardTitle>
          <span className="text-sm text-muted-foreground">
            Avg: <span className="font-semibold text-destructive">{avgRate}%</span>
          </span>
        </div>
      </CardHeader>
      <CardContent>
        <ResponsiveContainer width="100%" height={300}>
          <ComposedChart data={chartData}>
            <CartesianGrid strokeDasharray="3 3" className="stroke-muted" />
            <XAxis
              dataKey="week"
              tick={{ fontSize: 11 }}
              className="fill-muted-foreground"
              interval={Math.max(0, Math.floor(chartData.length / 12))}
            />
            <YAxis
              tick={{ fontSize: 11 }}
              className="fill-muted-foreground"
              domain={[0, (dataMax: number) => Math.min(100, Math.ceil((dataMax + 5) / 5) * 5)]}
              tickFormatter={(v) => `${v}%`}
            />
            <Tooltip
              content={({ active, payload }) => {
                if (!active || !payload?.length) return null;
                const data = payload[0].payload;
                return (
                  <div className="bg-popover border border-border rounded-lg p-3 shadow-lg text-sm">
                    <p className="font-semibold mb-1">Week of {data.weekFull}</p>
                    <p className="text-destructive">
                      Rejection Rate: <span className="font-bold">{data.rejectionRate}%</span>
                    </p>
                    <p className="text-muted-foreground">
                      {data.rejected} rejected / {data.total} total
                    </p>
                    <p className="text-foreground/70">
                      Trend (4w avg): <span className="font-semibold">{data.trend}%</span>
                    </p>
                  </div>
                );
              }}
            />
            <Bar
              dataKey="rejectionRate"
              fill="hsl(var(--destructive))"
              radius={[4, 4, 0, 0]}
              name="Rejection Rate %"
              opacity={0.7}
            />
            <Line
              type="monotone"
              dataKey="trend"
              stroke="hsl(var(--foreground))"
              strokeWidth={2}
              dot={false}
              name="4-week Trend"
            />
          </ComposedChart>
        </ResponsiveContainer>
      </CardContent>
    </Card>
  );
}
