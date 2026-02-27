import { useState, useMemo, useCallback } from "react";
import {
  DndContext,
  DragEndEvent,
  DragOverlay,
  DragStartEvent,
  PointerSensor,
  TouchSensor,
  useSensor,
  useSensors,
  closestCorners,
} from "@dnd-kit/core";
import { KanbanColumn } from "./KanbanColumn";
import { KanbanCard } from "./KanbanCard";
import { KanbanCardDialog } from "./KanbanCardDialog";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Reply } from "@/hooks/useInboxData";
import { useIsMobile } from "@/hooks/use-mobile";

interface KanbanBoardProps {
  replies: Reply[];
  user: any;
  onRefresh: () => void;
  onHandleThis: (replyId: string) => void;
  onHandleThisTopProperty: (replyId: string) => void;
  onSendToSales: (replyId: string) => void;
  onSkip: (replyId: string) => void;
  isAdmin?: boolean;
}

interface ColumnConfig {
  id: string;
  title: string;
  statuses: string[];
  color: string;
  defaultWidth: number;
  mobileWidth: number;
  minWidth: number;
  maxWidth: number;
}

const defaultColumns: ColumnConfig[] = [
  { id: "new", title: "🆕 New", statuses: ["new"], color: "bg-blue-500/10 border-blue-500/20", defaultWidth: 320, mobileWidth: 280, minWidth: 200, maxWidth: 500 },
  { id: "assigned", title: "📋 Assigned", statuses: ["assigned"], color: "bg-purple-500/10 border-purple-500/20", defaultWidth: 340, mobileWidth: 300, minWidth: 250, maxWidth: 500 },
  { id: "sent_to_sales", title: "💼 Sent to Sales", statuses: ["sent_to_sales"], color: "bg-indigo-500/10 border-indigo-500/20", defaultWidth: 320, mobileWidth: 280, minWidth: 200, maxWidth: 500 },
  { id: "not_interested", title: "🚫 Not Int...", statuses: ["done"], color: "bg-gray-500/10 border-gray-500/20", defaultWidth: 160, mobileWidth: 140, minWidth: 120, maxWidth: 400 },
  { id: "already_on_platform", title: "✅ Already...", statuses: ["skipped"], color: "bg-green-500/10 border-green-500/20", defaultWidth: 160, mobileWidth: 140, minWidth: 120, maxWidth: 400 },
  { id: "rejected", title: "❌ Reject...", statuses: ["rejected"], color: "bg-red-500/10 border-red-500/20", defaultWidth: 160, mobileWidth: 140, minWidth: 120, maxWidth: 400 },
  { id: "autoresponder", title: "🤖 Auto...", statuses: ["autoresponder"], color: "bg-yellow-500/10 border-yellow-500/20", defaultWidth: 160, mobileWidth: 140, minWidth: 120, maxWidth: 400 },
];

// Load saved widths from localStorage
const loadSavedWidths = (): Record<string, number> => {
  try {
    const saved = localStorage.getItem('kanban-column-widths');
    if (saved) {
      return JSON.parse(saved);
    }
  } catch (e) {
    console.error('Failed to load saved column widths:', e);
  }
  return {};
};

// Save widths to localStorage
const saveWidths = (widths: Record<string, number>) => {
  try {
    localStorage.setItem('kanban-column-widths', JSON.stringify(widths));
  } catch (e) {
    console.error('Failed to save column widths:', e);
  }
};

export const KanbanBoard = ({ replies, user, onRefresh, onHandleThis, onHandleThisTopProperty, onSendToSales, onSkip, isAdmin = false }: KanbanBoardProps) => {
  const isMobile = useIsMobile();
  const [activeReply, setActiveReply] = useState<Reply | null>(null);
  const [selectedReply, setSelectedReply] = useState<Reply | null>(null);
  const [columnWidths, setColumnWidths] = useState<Record<string, number>>(() => {
    const saved = loadSavedWidths();
    const initial: Record<string, number> = {};
    defaultColumns.forEach(col => {
      initial[col.id] = saved[col.id] ?? col.defaultWidth;
    });
    return initial;
  });

  // Get effective column width based on mobile state
  const getEffectiveWidth = useCallback((columnId: string) => {
    if (isMobile) {
      const col = defaultColumns.find(c => c.id === columnId);
      return col?.mobileWidth ?? 200;
    }
    return columnWidths[columnId] ?? defaultColumns.find(c => c.id === columnId)?.defaultWidth ?? 320;
  }, [isMobile, columnWidths]);

  const handleColumnWidthChange = useCallback((columnId: string, newWidth: number) => {
    if (isMobile) return; // Disable resizing on mobile
    setColumnWidths(prev => {
      const updated = { ...prev, [columnId]: newWidth };
      saveWidths(updated);
      return updated;
    });
  }, [isMobile]);

  // Add touch sensor for mobile drag and drop
  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: {
        distance: 8,
      },
    }),
    useSensor(TouchSensor, {
      activationConstraint: {
        delay: 200,
        tolerance: 5,
      },
    })
  );

  const groupedReplies = useMemo(() => {
    const groups: Record<string, Reply[]> = {};
    
    defaultColumns.forEach(col => {
      groups[col.id] = [];
    });

    replies.forEach(reply => {
      // Find matching column by status
      const column = defaultColumns.find(col => col.statuses.includes(reply.status));
      if (column) {
        groups[column.id].push(reply);
      }
    });

    return groups;
  }, [replies]);

  const logAction = async (replyId: string, actionType: string, additionalData: any = {}) => {
    try {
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

  const handleResendWebhook = async (replyId: string) => {
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const { error } = await supabase.functions.invoke('resend-single-webhook', {
        body: { replyId, actionType: 'handle_this' },
        headers: {
          Authorization: `Bearer ${sessionData.session?.access_token}`,
        },
      });

      if (error) throw error;
      toast.success('Webhook sent successfully');
      onRefresh();
    } catch (error) {
      console.error('Error sending webhook:', error);
      toast.error('Failed to send webhook');
    }
  };

  const handleBulkResendWebhooksForColumn = async (
    columnId: string,
    onProgress?: (current: number, total: number, status: 'sending' | 'success' | 'error', propertyName?: string) => void
  ) => {
    const columnReplies = groupedReplies[columnId] || [];
    if (columnReplies.length === 0) return;

    const total = columnReplies.length;
    
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      let successCount = 0;
      let failCount = 0;

      for (let i = 0; i < columnReplies.length; i++) {
        const reply = columnReplies[i];
        const propertyName = reply.property_name || reply.lead_name || 'Unknown';
        
        // Notify progress - sending
        onProgress?.(i + 1, total, 'sending', propertyName);
        
        try {
          const { error } = await supabase.functions.invoke('resend-single-webhook', {
            body: { replyId: reply.id, actionType: 'handle_this' },
            headers: {
              Authorization: `Bearer ${sessionData.session?.access_token}`,
            },
          });
          
          if (error) throw error;
          successCount++;
          
          // Notify progress - success
          onProgress?.(i + 1, total, 'success', propertyName);
          
        } catch (err) {
          failCount++;
          // Notify progress - error
          onProgress?.(i + 1, total, 'error', propertyName);
          console.error(`Failed to send webhook for ${reply.id}:`, err);
        }
        
        // Wait 3 seconds before next webhook (except for the last one)
        if (i < columnReplies.length - 1) {
          await new Promise(resolve => setTimeout(resolve, 3000));
        }
      }

      if (failCount === 0) {
        toast.success(`Successfully sent ${successCount} webhooks`);
      } else {
        toast.warning(`Sent ${successCount} webhooks, ${failCount} failed`);
      }
      onRefresh();
    } catch (error) {
      console.error('Error in bulk webhook send:', error);
      toast.error('Failed to send webhooks');
    }
  };

  const handleDragStart = (event: DragStartEvent) => {
    const reply = replies.find(r => r.id === event.active.id);
    setActiveReply(reply || null);
  };

  const handleDragEnd = async (event: DragEndEvent) => {
    const { active, over } = event;
    setActiveReply(null);

    if (!over || active.id === over.id) return;

    const replyId = active.id as string;
    const targetColumnId = over.id as string;
    const reply = replies.find(r => r.id === replyId);

    if (!reply) return;

    let newStatus = reply.status;

    // Map column to status
    const targetColumn = defaultColumns.find(col => col.id === targetColumnId);
    
    if (targetColumn && targetColumn.statuses.length > 0) {
      newStatus = targetColumn.statuses[0];
    }

    if (newStatus === reply.status) {
      return; // No change needed
    }

    try {
      const { error } = await supabase
        .from("replies")
        .update({ status: newStatus })
        .eq("id", replyId);

      if (error) throw error;

      await logAction(replyId, "status_changed_via_kanban", {
        old_status: reply.status,
        new_status: newStatus,
        column: targetColumnId
      });

      toast.success("Status updated");
      onRefresh();
    } catch (error) {
      console.error("Error updating status:", error);
      toast.error("Failed to update status");
      onRefresh(); // Revert optimistic update
    }
  };

  return (
    <>
      <div className="mb-4 px-2">
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <span className="font-semibold text-foreground">{replies.length}</span>
          <span>total {replies.length === 1 ? 'lead' : 'leads'}</span>
        </div>
      </div>
      
      <DndContext
        sensors={sensors}
        collisionDetection={closestCorners}
        onDragStart={handleDragStart}
        onDragEnd={handleDragEnd}
      >
        <div className={`flex gap-2 md:gap-4 h-full overflow-x-auto pb-4 ${isMobile ? 'snap-x snap-mandatory' : ''}`}>
          {defaultColumns.map(column => {
            const effectiveWidth = getEffectiveWidth(column.id);
            return (
              <KanbanColumn
                key={column.id}
                id={column.id}
                title={column.title}
                color={column.color}
                replies={groupedReplies[column.id] || []}
                onCardClick={(reply) => setSelectedReply(reply)}
                userId={user?.id}
                width={effectiveWidth}
                minWidth={isMobile ? column.mobileWidth : column.minWidth}
                maxWidth={column.maxWidth}
                isCompact={effectiveWidth < 250 || isMobile}
                isMobile={isMobile}
                isAdmin={isAdmin}
                onResendWebhook={(column.id === 'assigned' || column.id === 'sent_to_sales') ? handleResendWebhook : undefined}
                onBulkResendWebhooks={(column.id === 'assigned' || column.id === 'sent_to_sales') ? (onProgress) => handleBulkResendWebhooksForColumn(column.id, onProgress) : undefined}
                onWidthChange={isMobile ? undefined : (newWidth) => handleColumnWidthChange(column.id, newWidth)}
              />
            );
          })}
        </div>

        <DragOverlay>
          {activeReply ? (
            <div className="rotate-3 opacity-80">
              <KanbanCard
                reply={activeReply}
                onClick={() => {}}
                userId={user?.id}
                isCompact={isMobile}
              />
            </div>
          ) : null}
        </DragOverlay>
      </DndContext>

      <KanbanCardDialog
        reply={selectedReply}
        open={!!selectedReply}
        onClose={() => setSelectedReply(null)}
        onRefresh={onRefresh}
        onHandleThis={onHandleThis}
        onHandleThisTopProperty={onHandleThisTopProperty}
        onSendToSales={onSendToSales}
        onSkip={onSkip}
        userId={user?.id}
        userEmail={user?.email}
        isAdmin={isAdmin}
      />
    </>
  );
};
