import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ChartContainer, ChartTooltip, ChartTooltipContent } from "@/components/ui/chart";
import { BarChart, Bar, PieChart, Pie, Cell, XAxis, YAxis, CartesianGrid, ResponsiveContainer, Legend } from "recharts";
import { Clock, TrendingUp, UserCheck, Users, AlertCircle } from "lucide-react";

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

interface JSSAnalyticsProps {
  replies: Reply[];
  actionLogs: ActionLog[];
  profiles: Profile[];
}

export function JSSAnalytics({ replies, actionLogs, profiles }: JSSAnalyticsProps) {
  // Detect auto-replies (OOO, bounces, auto-responses) - both by keywords and status
  const autoReplyKeywords = ['out of office', 'ooo', 'automatic reply', 'auto-reply', 'away', 'vacation', 'bounce', 'delivery failure', 'undeliverable'];
  const autoReplies = replies.filter(r => 
    r.status === 'autoresponder' ||
    (r.body && autoReplyKeywords.some(keyword => 
      r.body!.toLowerCase().includes(keyword)
    ))
  );

  // Get JSS members (users who have taken any actions)
  const jssUserIds = [...new Set(actionLogs.map(log => log.performed_by))];
  const jssUsers = profiles.filter(p => jssUserIds.includes(p.id));

  // Get skipped reply IDs to exclude from "handled" count
  const skippedReplyIds = new Set(
    actionLogs.filter(log => ['skipped', 'skip'].includes(log.action_type)).map(log => log.reply_id)
  );

  // Calculate replies handled by JSS (exclude skipped/not interested)
  const repliesHandledByJSS = replies.filter(r => 
    r.status !== 'new' && r.status !== null && !skippedReplyIds.has(r.id)
  );

  // Calculate decision types based on reply status (exclude skipped/not interested from decisive actions)
  const selfAssignReplies = replies.filter(r => 
    (r.status === 'assigned' || r.status === 'done') && !skippedReplyIds.has(r.id)
  );
  const forwardToSalesReplies = replies.filter(r => 
    (r.status === 'sales' || r.status === 'sent_to_sales') && !skippedReplyIds.has(r.id)
  );
  const rejectReplies = replies.filter(r => 
    r.status === 'rejected' && !skippedReplyIds.has(r.id)
  );
  
  // Get replies marked as "Lead not interested"
  const skippedReplies = replies.filter(r => skippedReplyIds.has(r.id));

  const totalDecisions = selfAssignReplies.length + forwardToSalesReplies.length + rejectReplies.length;
  const totalWithSkipped = totalDecisions + skippedReplies.length;
  
  const decisionData = [
    { 
      name: 'Self Assign', 
      value: selfAssignReplies.length, 
      percentage: totalWithSkipped > 0 ? ((selfAssignReplies.length / totalWithSkipped) * 100).toFixed(1) : '0',
      color: "hsl(var(--chart-1))"
    },
    { 
      name: 'Forward to Sales', 
      value: forwardToSalesReplies.length,
      percentage: totalWithSkipped > 0 ? ((forwardToSalesReplies.length / totalWithSkipped) * 100).toFixed(1) : '0',
      color: "hsl(var(--chart-2))"
    },
    { 
      name: 'Reject', 
      value: rejectReplies.length,
      percentage: totalWithSkipped > 0 ? ((rejectReplies.length / totalWithSkipped) * 100).toFixed(1) : '0',
      color: "hsl(var(--chart-4))"
    },
    { 
      name: 'Lead not interested', 
      value: skippedReplies.length,
      percentage: totalWithSkipped > 0 ? ((skippedReplies.length / totalWithSkipped) * 100).toFixed(1) : '0',
      color: "hsl(var(--chart-3))"
    }
  ];

  // Calculate conversion rates (exclude skip/not interested from total)
  const acceptedLeads = selfAssignReplies.length + forwardToSalesReplies.length;
  const totalDecisiveReplies = acceptedLeads + rejectReplies.length;
  const acceptanceRate = totalDecisiveReplies > 0 
    ? ((acceptedLeads / totalDecisiveReplies) * 100).toFixed(1) 
    : '0';
  const rejectionRate = totalDecisiveReplies > 0 
    ? ((rejectReplies.length / totalDecisiveReplies) * 100).toFixed(1) 
    : '0';

  // Calculate average response time (time from email received to analyst decision)
  const calculateAvgResponseTime = (handledReplies: Reply[]) => {
    const times = handledReplies
      .map(reply => {
        if (!reply.assigned_at) return null;
        // Use email_timestamp (when email was actually received) instead of created_at
        const emailTime = reply.email_timestamp
          ? new Date(reply.email_timestamp).getTime()
          : new Date(reply.created_at).getTime();
        const assignedTime = new Date(reply.assigned_at).getTime();
        const diff = (assignedTime - emailTime) / (1000 * 60 * 60); // hours
        // Filter out negative values (data issues) and very large values (>30 days)
        return diff >= 0 && diff < 720 ? diff : null;
      })
      .filter(time => time !== null) as number[];

    if (times.length === 0) return 0;
    return times.reduce((sum, time) => sum + time, 0) / times.length;
  };

  const avgResponseTime = calculateAvgResponseTime(repliesHandledByJSS);

  // Per JSS member stats (based on action logs - who performed the action)
  const jssStats = jssUsers.map(user => {
    // Get all actions performed by this user
    const userActions = actionLogs.filter(log => log.performed_by === user.id);
    
    // Get reply IDs for each action type
    const userActionReplyIds = new Set(userActions.map(log => log.reply_id));
    const userReplies = replies.filter(r => userActionReplyIds.has(r.id));
    
    // Count by action type from action_logs - support both old and new action types
    const rejectActions = userActions.filter(log => 
      ['reject', 'rejected'].includes(log.action_type)
    ).length;
    
    const assignActions = userActions.filter(log => 
      ['self_assign', 'assigned', 'assign', 'handle_this'].includes(log.action_type)
    ).length;
    
    const salesActions = userActions.filter(log => 
      ['forward_to_sales', 'sales', 'send_to_sales'].includes(log.action_type)
    ).length;
    
    const skipActions = userActions.filter(log =>
      ['skipped', 'skip'].includes(log.action_type)
    ).length;

    const alreadyOnAlohaActions = userActions.filter(log =>
      log.action_type === 'already_on_aloha'
    ).length;

    const autoresponderActions = userActions.filter(log =>
      ['marked_autoresponder', 'autoresponder'].includes(log.action_type)
    ).length;
    
    const userTotal = rejectActions + assignActions + salesActions + skipActions + alreadyOnAlohaActions + autoresponderActions;
    const userDecisiveTotal = assignActions + salesActions + rejectActions;
    const userAvgTime = calculateAvgResponseTime(userReplies.filter(r => r.status !== 'new'));

    return {
      name: user.full_name || user.email,
      total: userTotal,
      selfAssign: assignActions,
      forward: salesActions,
      reject: rejectActions,
      skip: skipActions,
      alreadyOnAloha: alreadyOnAlohaActions,
      autoresponder: autoresponderActions,
      avgTime: userAvgTime.toFixed(1),
      acceptanceRate: userDecisiveTotal > 0 ? (((assignActions + salesActions) / userDecisiveTotal) * 100).toFixed(1) : '0'
    };
  }).sort((a, b) => b.total - a.total);

  const chartConfig = {
    selfAssign: { label: "Self Assign", color: "hsl(var(--chart-1))" },
    forward: { label: "To Sales", color: "hsl(var(--chart-2))" },
    reject: { label: "Reject", color: "hsl(var(--chart-4))" },
    skip: { label: "Lead not interested", color: "hsl(var(--chart-3))" },
    alreadyOnAloha: { label: "Already on Aloha", color: "hsl(var(--chart-5))" },
    autoresponder: { label: "Autoresponder", color: "hsl(var(--muted))" }
  };

  return (
    <div className="space-y-6">
      {/* Summary Cards */}
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <Card className="shadow-elegant">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Decisions</CardTitle>
            <UserCheck className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{totalWithSkipped}</div>
            <p className="text-xs text-muted-foreground">Actions taken by analysts</p>
          </CardContent>
        </Card>

        <Card className="shadow-elegant">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Decisive Actions</CardTitle>
            <Users className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{totalDecisions}</div>
            <p className="text-xs text-muted-foreground">Assign + Sales + Reject</p>
          </CardContent>
        </Card>

        <Card className="shadow-elegant">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Acceptance Rate</CardTitle>
            <TrendingUp className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{acceptanceRate}%</div>
            <p className="text-xs text-muted-foreground">Of decisive actions</p>
          </CardContent>
        </Card>

        <Card className="shadow-elegant">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Avg Response Time</CardTitle>
            <Clock className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{avgResponseTime.toFixed(1)}h</div>
            <p className="text-xs text-muted-foreground">Email to decision</p>
          </CardContent>
        </Card>
      </div>

      <Tabs defaultValue="overview" className="space-y-4">
        <TabsList>
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="perPerson">Per Person</TabsTrigger>
        </TabsList>

        <TabsContent value="overview" className="space-y-4">
          <div className="grid gap-6 md:grid-cols-2">
            {/* Decision Distribution */}
            <Card className="shadow-elegant">
              <CardHeader>
                <CardTitle>Decision Distribution</CardTitle>
              </CardHeader>
              <CardContent>
                <ChartContainer config={chartConfig} className="h-[300px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={decisionData}
                        cx="50%"
                        cy="50%"
                        labelLine={false}
                        label={({ name, percentage }) => `${name}: ${percentage}%`}
                        outerRadius={80}
                        fill="hsl(var(--chart-1))"
                        dataKey="value"
                      >
                        {decisionData.map((entry, index) => (
                          <Cell key={`cell-${index}`} fill={entry.color} />
                        ))}
                      </Pie>
                      <ChartTooltip content={<ChartTooltipContent />} />
                    </PieChart>
                  </ResponsiveContainer>
                </ChartContainer>
              </CardContent>
            </Card>

            {/* Decision Stats Table */}
            <Card className="shadow-elegant">
              <CardHeader>
                <CardTitle>Decision Statistics</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-4">
                  {decisionData.map((decision) => (
                    <div key={decision.name} className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <div className="w-3 h-3 rounded-full" style={{ backgroundColor: decision.color }} />
                        <span className="text-sm font-medium">{decision.name}</span>
                      </div>
                      <div className="flex items-center gap-4">
                        <Badge variant="secondary">{decision.value}</Badge>
                        <span className="text-sm text-muted-foreground w-12 text-right">{decision.percentage}%</span>
                      </div>
                    </div>
                  ))}
                  <div className="pt-4 border-t">
                    <div className="flex justify-between items-center">
                      <span className="text-sm font-medium">Total Actions:</span>
                      <Badge>{totalWithSkipped}</Badge>
                    </div>
                    <div className="flex justify-between items-center mt-2">
                      <span className="text-sm font-medium">Decisive Actions:</span>
                      <Badge variant="secondary">{totalDecisions}</Badge>
                    </div>
                    <div className="flex justify-between items-center mt-2">
                      <span className="text-sm font-medium">Rejection Rate:</span>
                      <span className="text-sm font-bold text-red-600">{rejectionRate}%</span>
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        <TabsContent value="perPerson" className="space-y-4">
          <Card className="shadow-elegant">
            <CardHeader>
              <CardTitle>JSS Performance (Per Person)</CardTitle>
            </CardHeader>
            <CardContent>
              {jssStats.length === 0 ? (
                <p className="text-center text-muted-foreground py-8">No JSS data</p>
              ) : (
                <>
                  <ChartContainer config={chartConfig} className="h-[300px] w-full mb-6">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={jssStats} margin={{ top: 5, right: 10, left: 10, bottom: 60 }}>
                        <CartesianGrid strokeDasharray="3 3" className="stroke-muted" />
                        <XAxis 
                          dataKey="name" 
                          className="text-xs"
                          tick={{ fill: "hsl(var(--muted-foreground))" }}
                          angle={-45}
                          textAnchor="end"
                        />
                        <YAxis 
                          className="text-xs"
                          tick={{ fill: "hsl(var(--muted-foreground))" }}
                        />
                        <ChartTooltip content={<ChartTooltipContent />} />
                        <Legend wrapperStyle={{ paddingTop: "20px" }} />
                        <Bar dataKey="selfAssign" fill="hsl(var(--chart-1))" name="Self Assign" stackId="a" />
                        <Bar dataKey="forward" fill="hsl(var(--chart-2))" name="To Sales" stackId="a" />
                        <Bar dataKey="reject" fill="hsl(var(--chart-4))" name="Reject" stackId="a" />
                        <Bar dataKey="skip" fill="hsl(var(--chart-3))" name="Lead not interested" stackId="a" />
                        <Bar dataKey="alreadyOnAloha" fill="hsl(var(--chart-5))" name="Already on Aloha" stackId="a" />
                        <Bar dataKey="autoresponder" fill="hsl(var(--muted))" name="Autoresponder" stackId="a" />
                      </BarChart>
                    </ResponsiveContainer>
                  </ChartContainer>

                  <div className="space-y-4">
                    {jssStats.map((stat) => (
                      <Card key={stat.name} className="shadow-sm">
                        <CardContent className="pt-6">
                          <div className="flex justify-between items-start mb-4">
                            <div>
                              <h3 className="font-semibold">{stat.name}</h3>
                              <p className="text-sm text-muted-foreground">Total: {stat.total} decisions</p>
                            </div>
                            <Badge variant="outline">{stat.acceptanceRate}% acceptance</Badge>
                          </div>
                          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
                            <div>
                              <p className="text-muted-foreground">Self Assign</p>
                              <p className="text-lg font-semibold">{stat.selfAssign}</p>
                            </div>
                            <div>
                              <p className="text-muted-foreground">To Sales</p>
                              <p className="text-lg font-semibold">{stat.forward}</p>
                            </div>
                            <div>
                              <p className="text-muted-foreground">Reject</p>
                              <p className="text-lg font-semibold">{stat.reject}</p>
                            </div>
                            <div>
                              <p className="text-muted-foreground">Lead not interested</p>
                              <p className="text-lg font-semibold">{stat.skip}</p>
                            </div>
                            <div>
                              <p className="text-muted-foreground">Already on Aloha</p>
                              <p className="text-lg font-semibold">{stat.alreadyOnAloha}</p>
                            </div>
                            <div>
                              <p className="text-muted-foreground">Autoresponder</p>
                              <p className="text-lg font-semibold">{stat.autoresponder}</p>
                            </div>
                            <div>
                              <p className="text-muted-foreground">Avg Time</p>
                              <p className="text-lg font-semibold">{stat.avgTime}h</p>
                            </div>
                          </div>
                        </CardContent>
                      </Card>
                    ))}
                  </div>
                </>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
