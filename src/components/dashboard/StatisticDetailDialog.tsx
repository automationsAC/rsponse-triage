import { useState, useMemo } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Search, ExternalLink, Check, CalendarIcon } from "lucide-react";

import { ScrollArea } from "@/components/ui/scroll-area";
import { getCountryName, getCountryFlag } from "@/lib/countryMapping";
import { supabase } from "@/integrations/supabase/client";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { dateToNoonCET, formatDateCET, isDateOnOrAfterCET, isDateOnOrBeforeCET } from "@/lib/dateUtils";

interface Reply {
  id: string;
  status: string;
  lead_email: string;
  lead_name: string | null;
  campaign_name: string | null;
  created_at: string;
  email_timestamp: string | null;
  property_id: string | null;
  body: string | null;
}

interface Property {
  "Property UUID": string;
  "Property Name": string | null;
  "Property Country": string | null;
  "Status": string | null;
  "Property URL": string | null;
  "Photo URL 1": string | null;
}

interface ActionLog {
  id: string;
  reply_id: string;
  action_type: string;
  performed_at: string;
}

interface HandledLead {
  id: string;
  property_name: string | null;
  email_override: string | null;
  country_override: string | null;
  is_live: boolean;
  went_live_at: string | null;
  created_at: string;
  property_id?: string | null;
}

interface StatisticDetailDialogProps {
  open: boolean;
  onClose: () => void;
  statisticType: string;
  statisticTitle: string;
  replies: Reply[];
  properties: Property[];
  actionLogs: ActionLog[];
  handledLeadsLive?: HandledLead[];
  dateFrom?: Date;
  dateTo?: Date;
}

export function StatisticDetailDialog({
  open,
  onClose,
  statisticType,
  statisticTitle,
  replies,
  properties,
  actionLogs,
  handledLeadsLive = [],
  dateFrom,
  dateTo,
}: StatisticDetailDialogProps) {
  const [searchTerm, setSearchTerm] = useState("");
  const [editingLeadId, setEditingLeadId] = useState<string | null>(null);
  const queryClient = useQueryClient();

  // Check if this is a handled leads type (uses different data source)
  const isHandledLeadsType = statisticType === "total_live" || statisticType === "went_live";

  // Filter handled leads for live statistics
  const filteredHandledLeads = useMemo(() => {
    if (!isHandledLeadsType) return [];

    switch (statisticType) {
      case "total_live":
        return handledLeadsLive;

      case "went_live":
        return handledLeadsLive.filter(lead => {
          if (!lead.went_live_at) return false;
          // Use CET-aware date comparison to avoid timezone issues
          if (dateFrom && !isDateOnOrAfterCET(lead.went_live_at, dateFrom)) return false;
          if (dateTo && !isDateOnOrBeforeCET(lead.went_live_at, dateTo)) return false;
          return true;
        });

      default:
        return [];
    }
  }, [statisticType, handledLeadsLive, dateFrom, dateTo, isHandledLeadsType]);

  // Filter replies based on statistic type
  const filteredReplies = useMemo(() => {
    if (isHandledLeadsType) return [];

    let filtered: Reply[] = [];

    switch (statisticType) {
      case "handled":
        // Assigned or Done status, excluding skipped
        const skippedReplyIds = new Set(
          actionLogs
            .filter(log => log.action_type === 'skipped' || log.action_type === 'skip')
            .map(log => log.reply_id)
        );
        filtered = replies.filter(
          r => (r.status === "assigned" || r.status === "done") && !skippedReplyIds.has(r.id)
        );
        break;

      case "rejected":
        filtered = replies.filter(r => r.status === "rejected");
        break;

      case "not_interested":
        const skippedIds = new Set(
          actionLogs
            .filter(log => log.action_type === 'skipped' || log.action_type === 'skip')
            .map(log => log.reply_id)
        );
        filtered = replies.filter(r => skippedIds.has(r.id));
        break;

      case "sent_to_sales":
        filtered = replies.filter(r => r.status === "sent_to_sales");
        break;

      case "already_live":
        const alreadyLiveIds = new Set(
          actionLogs
            .filter(log => log.action_type === 'already_on_aloha')
            .map(log => log.reply_id)
        );
        filtered = replies.filter(r => alreadyLiveIds.has(r.id));
        break;

      case "autoresponder":
        filtered = replies.filter(r => r.status === "autoresponder");
        break;

      case "not_handled":
        filtered = replies.filter(r => r.status === "new");
        break;

      default:
        filtered = replies;
    }

    return filtered;
  }, [statisticType, replies, actionLogs, isHandledLeadsType]);

  // Create property lookup map
  const propertyMap = useMemo(() => {
    const map = new Map<string, Property>();
    properties.forEach(p => {
      map.set(p["Property UUID"], p);
    });
    return map;
  }, [properties]);

  // Join replies with properties and apply search (for reply-based data)
  const displayData = useMemo(() => {
    if (isHandledLeadsType) return [];

    const joined = filteredReplies.map(reply => {
      const property = reply.property_id ? propertyMap.get(reply.property_id) : null;
      return {
        reply,
        property,
      };
    });

    // Apply search filter
    if (!searchTerm.trim()) {
      return joined;
    }

    const search = searchTerm.toLowerCase();
    return joined.filter(item => {
      const matchesReply = 
        item.reply.lead_email?.toLowerCase().includes(search) ||
        item.reply.lead_name?.toLowerCase().includes(search) ||
        item.reply.campaign_name?.toLowerCase().includes(search);
      
      const matchesProperty = item.property && (
        item.property["Property Name"]?.toLowerCase().includes(search) ||
        item.property["Property Country"]?.toLowerCase().includes(search)
      );

      return matchesReply || matchesProperty;
    });
  }, [filteredReplies, propertyMap, searchTerm, isHandledLeadsType]);

  // Filter handled leads by search (for live properties data)
  const displayHandledLeads = useMemo(() => {
    if (!isHandledLeadsType) return [];

    // Join with property photos directly via property_id
    const leadsWithPhotos = filteredHandledLeads.map(lead => {
      const property = lead.property_id ? propertyMap.get(lead.property_id) : null;
      return { lead, property };
    });

    if (!searchTerm.trim()) {
      return leadsWithPhotos;
    }

    const search = searchTerm.toLowerCase();
    return leadsWithPhotos.filter(({ lead }) => 
      lead.property_name?.toLowerCase().includes(search) ||
      lead.email_override?.toLowerCase().includes(search) ||
      lead.country_override?.toLowerCase().includes(search)
    );
  }, [filteredHandledLeads, searchTerm, isHandledLeadsType, propertyMap]);

  // Calculate display count based on type
  const displayCount = isHandledLeadsType ? displayHandledLeads.length : displayData.length;

  // Handle went_live_at update
  const handleWentLiveAtUpdate = async (leadId: string, date: Date | undefined) => {
    try {
      const { error } = await supabase
        .from("handled_leads")
        .update({ 
          went_live_at: date ? dateToNoonCET(date) : null,
          is_live: !!date
        })
        .eq("id", leadId);

      if (error) throw error;

      toast.success("Went live date updated");
      queryClient.invalidateQueries({ queryKey: ["dashboard-handled-leads"] });
      setEditingLeadId(null);
    } catch (error) {
      console.error("Failed to update went_live_at:", error);
      toast.error("Failed to update date");
    }
  };

  const getStatusBadge = (status: string) => {
    const statusConfig: Record<string, { variant: "default" | "secondary" | "destructive" | "outline", label: string }> = {
      new: { variant: "secondary", label: "New" },
      assigned: { variant: "default", label: "Assigned" },
      done: { variant: "default", label: "Done" },
      sent_to_sales: { variant: "default", label: "Sent to Sales" },
      rejected: { variant: "destructive", label: "Rejected" },
      autoresponder: { variant: "outline", label: "Autoresponder" },
    };

    const config = statusConfig[status] || { variant: "secondary" as const, label: status };
    return <Badge variant={config.variant}>{config.label}</Badge>;
  };

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="max-w-6xl max-h-[80vh]">
        <DialogHeader>
          <DialogTitle className="text-2xl">
            {statisticTitle} - {displayCount} {displayCount === 1 ? 'Property' : 'Properties'}
          </DialogTitle>
        </DialogHeader>

        {/* Search */}
        <div className="relative">
          <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Search by property name, email, country..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="pl-10"
          />
        </div>

        {/* Table */}
        <ScrollArea className="h-[calc(80vh-200px)]">
          {isHandledLeadsType ? (
            // Handled Leads Table (for Total Live and Went Live)
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-[80px]">Photo</TableHead>
                  <TableHead>Property Name</TableHead>
                  <TableHead>Email</TableHead>
                  <TableHead>Country</TableHead>
                  <TableHead>Went Live</TableHead>
                  <TableHead>Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {displayHandledLeads.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={6} className="text-center py-8 text-muted-foreground">
                      No properties found
                    </TableCell>
                  </TableRow>
                ) : (
                  displayHandledLeads.map(({ lead, property }) => (
                    <TableRow key={lead.id}>
                      <TableCell>
                        {property && property["Photo URL 1"] ? (
                          <Avatar className="h-12 w-12 rounded-md">
                            <AvatarImage src={property["Photo URL 1"]} alt={lead.property_name || "Property"} />
                            <AvatarFallback className="rounded-md">
                              {lead.property_name?.charAt(0) || "P"}
                            </AvatarFallback>
                          </Avatar>
                        ) : (
                          <div className="h-12 w-12 rounded-md bg-muted flex items-center justify-center text-muted-foreground text-xs">
                            No photo
                          </div>
                        )}
                      </TableCell>
                      <TableCell>
                        <div className="font-medium">
                          {lead.property_name || "No property name"}
                        </div>
                      </TableCell>
                      <TableCell>
                        <div className="text-sm">{lead.email_override || "-"}</div>
                      </TableCell>
                      <TableCell>
                        {lead.country_override ? (
                          <div className="flex items-center gap-2">
                            <span className="text-lg">{getCountryFlag(lead.country_override)}</span>
                            <span className="text-sm">{getCountryName(lead.country_override)}</span>
                          </div>
                        ) : (
                          <span className="text-sm text-muted-foreground">-</span>
                        )}
                      </TableCell>
                      <TableCell>
                        <Popover 
                          open={editingLeadId === lead.id} 
                          onOpenChange={(open) => setEditingLeadId(open ? lead.id : null)}
                        >
                          <PopoverTrigger asChild>
                            <Button
                              variant="ghost"
                              size="sm"
                              className="h-8 px-2 text-sm font-normal hover:bg-muted"
                            >
                            <CalendarIcon className="h-3.5 w-3.5 mr-1.5 text-muted-foreground" />
                              {lead.went_live_at 
                                ? formatDateCET(lead.went_live_at, "MMM dd, yyyy")
                                : "Set date"}
                            </Button>
                          </PopoverTrigger>
                          <PopoverContent className="w-auto p-0" align="start">
                            <Calendar
                              mode="single"
                              selected={lead.went_live_at ? new Date(lead.went_live_at) : undefined}
                              onSelect={(date) => handleWentLiveAtUpdate(lead.id, date)}
                              initialFocus
                            />
                          </PopoverContent>
                        </Popover>
                      </TableCell>
                      <TableCell>
                        {lead.is_live ? (
                          <Badge className="bg-green-500 hover:bg-green-600">
                            <Check className="h-3 w-3 mr-1" />
                            Live
                          </Badge>
                        ) : (
                          <Badge variant="secondary">Not Live</Badge>
                        )}
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          ) : (
            // Reply-based Table (for other statistics)
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-[80px]">Photo</TableHead>
                  <TableHead>Property Name</TableHead>
                  <TableHead>Lead Info</TableHead>
                  <TableHead>Campaign</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Date</TableHead>
                  <TableHead className="w-[50px]"></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {displayData.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={7} className="text-center py-8 text-muted-foreground">
                      No properties found
                    </TableCell>
                  </TableRow>
                ) : (
                  displayData.map(({ reply, property }) => (
                    <TableRow key={reply.id}>
                      <TableCell>
                        {property && property["Photo URL 1"] ? (
                          <Avatar className="h-12 w-12 rounded-md">
                            <AvatarImage src={property["Photo URL 1"]} alt={property["Property Name"] || "Property"} />
                            <AvatarFallback className="rounded-md">
                              {property["Property Name"]?.charAt(0) || "P"}
                            </AvatarFallback>
                          </Avatar>
                        ) : (
                          <div className="h-12 w-12 rounded-md bg-muted flex items-center justify-center text-muted-foreground text-xs">
                            No photo
                          </div>
                        )}
                      </TableCell>
                      <TableCell>
                        <div>
                          <div className="font-medium">
                            {property?.["Property Name"] || "No property linked"}
                          </div>
                          {property?.["Property Country"] && (
                            <div className="text-xs text-muted-foreground">
                              {property["Property Country"]}
                            </div>
                          )}
                        </div>
                      </TableCell>
                      <TableCell>
                        <div>
                          <div className="font-medium">{reply.lead_name || "Unknown"}</div>
                          <div className="text-xs text-muted-foreground">{reply.lead_email}</div>
                        </div>
                      </TableCell>
                      <TableCell>
                        <div className="text-sm">{reply.campaign_name || "-"}</div>
                      </TableCell>
                      <TableCell>
                        {getStatusBadge(reply.status)}
                      </TableCell>
                      <TableCell>
                        <div className="text-sm">
                          {formatDateCET(reply.email_timestamp || reply.created_at, "MMM dd, yyyy")}
                        </div>
                      </TableCell>
                      <TableCell>
                        {property?.["Property URL"] && (
                          <a
                            href={property["Property URL"]}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-primary hover:text-primary/80"
                          >
                            <ExternalLink className="h-4 w-4" />
                          </a>
                        )}
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          )}
        </ScrollArea>
      </DialogContent>
    </Dialog>
  );
}
