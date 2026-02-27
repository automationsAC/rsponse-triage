import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { AppLayout } from "@/components/layout/AppLayout";
import { useNavigate } from "react-router-dom";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { format } from "date-fns";
import { Skeleton } from "@/components/ui/skeleton";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Clock, User, Activity, Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import { useDebounce } from "@/hooks/useDebounce";

interface AuditEntry {
  id: string;
  reply_id: string;
  old_status?: string | null;
  new_status?: string;
  changed_at?: string;
  changed_by?: string | null;
  change_source?: string;
  action_type?: string;
  performed_at?: string;
  performed_by?: string | null;
  additional_data?: any;
  user_name?: string;
  user_email?: string;
  lead_email?: string;
  campaign_name?: string;
  entry_type: 'status_change' | 'action';
}

export default function AuditLog() {
  const navigate = useNavigate();
  const [auditLogs, setAuditLogs] = useState<AuditEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [user, setUser] = useState<any>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const debouncedSearch = useDebounce(searchQuery, 300);

  useEffect(() => {
    checkAuth();
  }, []);

  useEffect(() => {
    if (user) {
      fetchAuditLogs(debouncedSearch);
    }
  }, [debouncedSearch]);

  const checkAuth = async () => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      navigate("/auth");
      return;
    }
    setUser(user);
    fetchAuditLogs("");
  };

  const fetchAuditLogs = async (search: string) => {
    try {
      setLoading(true);
      
      // Fetch status change audit logs
      let statusQuery = supabase
        .from("reply_status_audit")
        .select("*")
        .order("changed_at", { ascending: false });

      // Fetch action logs
      let actionQuery = supabase
        .from("action_logs")
        .select("*")
        .order("performed_at", { ascending: false });

      // When no search, limit to recent entries for performance
      if (!search) {
        statusQuery = statusQuery.limit(250);
        actionQuery = actionQuery.limit(250);
      }

      const [{ data: statusData, error: statusError }, { data: actionData, error: actionError }] = await Promise.all([
        statusQuery,
        actionQuery,
      ]);

      if (statusError) throw statusError;
      if (actionError) throw actionError;

      // Get unique user IDs and reply IDs
      const userIds = new Set<string>();
      const replyIds = new Set<string>();
      
      statusData?.forEach(log => {
        if (log.changed_by) userIds.add(log.changed_by);
        if (log.reply_id) replyIds.add(log.reply_id);
      });
      
      actionData?.forEach(log => {
        if (log.performed_by) userIds.add(log.performed_by);
        if (log.reply_id) replyIds.add(log.reply_id);
      });

      // Fetch profiles
      const { data: profiles } = await supabase
        .from("profiles")
        .select("id, full_name, email")
        .in("id", Array.from(userIds));

      // Fetch replies - if searching, first find matching reply IDs
      let replyIdsToFetch = Array.from(replyIds);
      
      let matchingReplyIds: Set<string> | null = null;
      if (search) {
        // Server-side search: find replies matching the email
        const { data: matchingReplies } = await supabase
          .from("replies")
          .select("id")
          .ilike("lead_email", `%${search}%`);
        matchingReplyIds = new Set(matchingReplies?.map(r => r.id) || []);
        // Only fetch reply details for IDs that appear in both audit logs AND match search
        replyIdsToFetch = replyIdsToFetch.filter(id => matchingReplyIds!.has(id));
      }

      const { data: replies } = replyIdsToFetch.length > 0
        ? await supabase
            .from("replies")
            .select("id, lead_email, campaign_name")
            .in("id", replyIdsToFetch)
        : { data: [] as any[] };

      const profileMap = new Map(profiles?.map(p => [p.id, p]) || []);
      const replyMap = new Map((replies || []).map((r: any) => [r.id, r]));

      // Format status change logs
      const formattedStatusLogs = statusData?.map((log: any) => {
        const profile = log.changed_by ? profileMap.get(log.changed_by) : null;
        const reply = log.reply_id ? replyMap.get(log.reply_id) : null;
        
        return {
          id: log.id,
          reply_id: log.reply_id,
          old_status: log.old_status,
          new_status: log.new_status,
          changed_at: log.changed_at,
          changed_by: log.changed_by,
          change_source: log.change_source,
          user_name: profile?.full_name || "System",
          user_email: profile?.email,
          lead_email: reply?.lead_email,
          campaign_name: reply?.campaign_name,
          entry_type: 'status_change' as const,
        };
      }) || [];

      // Format action logs
      const formattedActionLogs = actionData?.map((log: any) => {
        const profile = log.performed_by ? profileMap.get(log.performed_by) : null;
        const reply = log.reply_id ? replyMap.get(log.reply_id) : null;
        
        return {
          id: log.id,
          reply_id: log.reply_id,
          action_type: log.action_type,
          performed_at: log.performed_at,
          performed_by: log.performed_by,
          additional_data: log.additional_data,
          user_name: profile?.full_name || "System",
          user_email: profile?.email,
          lead_email: reply?.lead_email,
          campaign_name: reply?.campaign_name,
          entry_type: 'action' as const,
        };
      }) || [];

      // Combine and sort by timestamp
      let combinedLogs = [...formattedStatusLogs, ...formattedActionLogs].sort((a, b) => {
        const timeA = a.entry_type === 'status_change' 
          ? new Date(a.changed_at || 0).getTime()
          : new Date(a.performed_at || 0).getTime();
        const timeB = b.entry_type === 'status_change'
          ? new Date(b.changed_at || 0).getTime()
          : new Date(b.performed_at || 0).getTime();
        return timeB - timeA; // Most recent first
      });

      // When searching, only keep entries that matched via reply lookup
      if (search && matchingReplyIds) {
        combinedLogs = combinedLogs.filter(log => log.reply_id && matchingReplyIds!.has(log.reply_id));
      }

      setAuditLogs(combinedLogs);
    } catch (error) {
      console.error("Error fetching audit logs:", error);
    } finally {
      setLoading(false);
    }
  };

  const getStatusColor = (status: string) => {
    const colors: Record<string, string> = {
      new: "bg-blue-500/10 text-blue-500 border-blue-500/20",
      assigned: "bg-purple-500/10 text-purple-500 border-purple-500/20",
      sent_to_sales: "bg-green-500/10 text-green-500 border-green-500/20",
      done: "bg-gray-500/10 text-gray-500 border-gray-500/20",
      rejected: "bg-red-500/10 text-red-500 border-red-500/20",
      autoresponder: "bg-yellow-500/10 text-yellow-500 border-yellow-500/20",
    };
    return colors[status] || "bg-gray-500/10 text-gray-500 border-gray-500/20";
  };

  const getActionColor = (actionType: string) => {
    const colors: Record<string, string> = {
      blocked: "bg-red-500/10 text-red-500 border-red-500/20",
      skipped: "bg-gray-500/10 text-gray-500 border-gray-500/20",
      handle_this: "bg-purple-500/10 text-purple-500 border-purple-500/20",
      send_to_sales: "bg-green-500/10 text-green-500 border-green-500/20",
      already_on_aloha: "bg-blue-500/10 text-blue-500 border-blue-500/20",
      sales_rep_assigned: "bg-emerald-500/10 text-emerald-500 border-emerald-500/20",
    };
    return colors[actionType] || "bg-gray-500/10 text-gray-500 border-gray-500/20";
  };

  const formatActionType = (actionType: string, additionalData?: any) => {
    const formatted: Record<string, string> = {
      blocked: "Blocked Lead",
      skipped: "Skipped",
      handle_this: "Handled by User",
      send_to_sales: "Sent to Sales",
      already_on_aloha: "Already on Aloha",
      sales_rep_assigned: "Sales Rep Assigned",
    };
    
    let label = formatted[actionType] || actionType;
    
    // Add block type info if available
    if (actionType === 'blocked' && additionalData?.block_type) {
      label += ` (${additionalData.block_type === 'domain' ? 'Domain' : 'Email'})`;
    }
    
    // Add sales rep name if available
    if (actionType === 'sales_rep_assigned' && additionalData?.sales_rep_name) {
      label += ` - ${additionalData.sales_rep_name}`;
    }
    
    return label;
  };

  const getTimestamp = (log: AuditEntry) => {
    if (log.entry_type === 'status_change') {
      return log.changed_at || '';
    }
    return log.performed_at || '';
  };

  return (
    <AppLayout>
      <div className="space-y-4">
         <div className="flex items-center justify-between mb-6">
           <div>
             <h2 className="text-3xl font-bold tracking-tight">Audit Log</h2>
             <p className="text-muted-foreground mt-1">
               Complete history of status changes and actions
             </p>
           </div>
           <div className="relative w-72">
             <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
             <Input
               placeholder="Search by email..."
               value={searchQuery}
               onChange={(e) => setSearchQuery(e.target.value)}
               className="pl-9"
             />
           </div>
         </div>
         {debouncedSearch && !loading && (
            <p className="text-sm text-muted-foreground mb-2">
              Showing {auditLogs.length} results
            </p>
          )}
        <Card className="p-6">
          {loading ? (
            <div className="space-y-3">
              {[...Array(10)].map((_, i) => (
                <Skeleton key={i} className="h-12 w-full" />
              ))}
            </div>
          ) : auditLogs.length === 0 ? (
            <div className="text-center py-12 text-muted-foreground">
              <Activity className="h-12 w-12 mx-auto mb-4 opacity-50" />
              <p>No audit logs found</p>
            </div>
          ) : (
            <ScrollArea className="h-[calc(100vh-16rem)]">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-[180px]">
                      <div className="flex items-center gap-2">
                        <Clock className="h-4 w-4" />
                        Timestamp
                      </div>
                    </TableHead>
                    <TableHead>Lead Email</TableHead>
                    <TableHead>Campaign</TableHead>
                    <TableHead className="text-center">Change / Action</TableHead>
                    <TableHead>
                      <div className="flex items-center gap-2">
                        <User className="h-4 w-4" />
                        Changed By
                      </div>
                    </TableHead>
                    <TableHead>Type</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {auditLogs.map((log) => {
                    const timestamp = getTimestamp(log);
                    return (
                      <TableRow key={log.id}>
                        <TableCell className="font-mono text-xs">
                          {format(new Date(timestamp), "MMM dd, yyyy HH:mm:ss")}
                        </TableCell>
                        <TableCell className="font-medium">
                          {log.lead_email || "—"}
                        </TableCell>
                        <TableCell className="text-sm text-muted-foreground">
                          {log.campaign_name || "—"}
                        </TableCell>
                        <TableCell>
                          {log.entry_type === 'status_change' ? (
                            <div className="flex items-center justify-center gap-2">
                              {log.old_status && (
                                <Badge
                                  variant="outline"
                                  className={getStatusColor(log.old_status)}
                                >
                                  {log.old_status}
                                </Badge>
                              )}
                              <span className="text-muted-foreground">→</span>
                              <Badge
                                variant="outline"
                                className={getStatusColor(log.new_status || '')}
                              >
                                {log.new_status}
                              </Badge>
                            </div>
                          ) : (
                            <div className="flex items-center justify-center">
                              <Badge
                                variant="outline"
                                className={getActionColor(log.action_type || '')}
                              >
                                {formatActionType(log.action_type || '', log.additional_data)}
                              </Badge>
                            </div>
                          )}
                        </TableCell>
                        <TableCell>
                          <div className="flex flex-col">
                            <span className="font-medium text-sm">
                              {log.user_name}
                            </span>
                            {log.user_email && (
                              <span className="text-xs text-muted-foreground">
                                {log.user_email}
                              </span>
                            )}
                          </div>
                        </TableCell>
                        <TableCell>
                          <Badge variant="secondary" className="text-xs">
                            {log.entry_type === 'status_change' ? log.change_source : 'action'}
                          </Badge>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </ScrollArea>
          )}
        </Card>
      </div>
    </AppLayout>
  );
}
