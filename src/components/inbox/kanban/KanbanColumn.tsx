import { useState, useCallback, useRef } from "react";
import { useDroppable } from "@dnd-kit/core";
import { useVirtualizer } from "@tanstack/react-virtual";
import { KanbanCard } from "./KanbanCard";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Send, Loader2, GripVertical, CheckCircle2, XCircle } from "lucide-react";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { Reply } from "@/hooks/useInboxData";

interface BulkSendProgress {
  current: number;
  total: number;
  status: 'sending' | 'success' | 'error';
  propertyName?: string;
}

interface KanbanColumnProps {
  id: string;
  title: string;
  color: string;
  replies: Reply[];
  onCardClick: (reply: Reply) => void;
  userId?: string;
  width?: number;
  minWidth?: number;
  maxWidth?: number;
  isCompact?: boolean;
  isMobile?: boolean;
  isAdmin?: boolean;
  onResendWebhook?: (replyId: string) => Promise<void>;
  onBulkResendWebhooks?: (onProgress?: (current: number, total: number, status: 'sending' | 'success' | 'error', propertyName?: string) => void) => Promise<void>;
  onWidthChange?: (newWidth: number) => void;
}

export const KanbanColumn = ({ 
  id, 
  title, 
  color, 
  replies, 
  onCardClick, 
  userId, 
  width = 320, 
  minWidth = 120,
  maxWidth = 500,
  isCompact = false,
  isMobile = false,
  isAdmin = false, 
  onResendWebhook, 
  onBulkResendWebhooks,
  onWidthChange 
}: KanbanColumnProps) => {
  const [isBulkSending, setIsBulkSending] = useState(false);
  const [bulkProgress, setBulkProgress] = useState<BulkSendProgress | null>(null);
  const [isResizing, setIsResizing] = useState(false);
  const resizeRef = useRef<{ startX: number; startWidth: number } | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  
  const { setNodeRef, isOver } = useDroppable({
    id: id,
  });

  // Virtualize the list to prevent rendering all cards at once
  const rowVirtualizer = useVirtualizer({
    count: replies.length,
    getScrollElement: () => scrollContainerRef.current,
    estimateSize: () => isCompact ? 80 : 120, // Estimated card height
    overscan: 5, // Render 5 extra items above/below viewport
  });

  const handleBulkResend = async () => {
    if (!onBulkResendWebhooks) return;
    
    const confirmed = window.confirm(
      `Are you sure you want to resend webhooks for ${replies.length} assigned leads?\n\nWebhooks will be sent one by one with a 3-second delay between each.`
    );
    if (!confirmed) return;

    setIsBulkSending(true);
    setBulkProgress(null);
    
    try {
      await onBulkResendWebhooks((current, total, status, propertyName) => {
        setBulkProgress({ current, total, status, propertyName });
      });
    } finally {
      setIsBulkSending(false);
      // Keep progress visible for 2 seconds after completion
      setTimeout(() => setBulkProgress(null), 2000);
    }
  };

  const handleResizeStart = useCallback((e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsResizing(true);
    resizeRef.current = { startX: e.clientX, startWidth: width };

    const handleMouseMove = (moveEvent: MouseEvent) => {
      if (!resizeRef.current || !onWidthChange) return;
      const delta = moveEvent.clientX - resizeRef.current.startX;
      const newWidth = Math.max(minWidth, Math.min(maxWidth, resizeRef.current.startWidth + delta));
      onWidthChange(newWidth);
    };

    const handleMouseUp = () => {
      setIsResizing(false);
      resizeRef.current = null;
      document.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseup', handleMouseUp);
    };

    document.addEventListener('mousemove', handleMouseMove);
    document.addEventListener('mouseup', handleMouseUp);
  }, [width, minWidth, maxWidth, onWidthChange]);

  return (
    <div
      ref={setNodeRef}
      className={`flex flex-col bg-card rounded-lg border-2 transition-colors relative flex-shrink-0 ${
        isOver ? "border-primary bg-accent/50" : color
      } ${isMobile ? 'snap-start' : ''}`}
      style={{
        minWidth: `${width}px`,
        width: `${width}px`
      }}
    >
      <div className={`border-b flex items-center justify-between ${isMobile ? 'p-2' : 'p-4'}`}>
        <h3 className={`font-semibold truncate ${isMobile ? 'text-xs' : 'text-sm'}`}>{title}</h3>
        <div className="flex items-center gap-1 md:gap-2">
          {isAdmin && onBulkResendWebhooks && replies.length > 0 && !isMobile && (
            <TooltipProvider>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={handleBulkResend}
                    disabled={isBulkSending}
                    className="h-6 px-2 text-xs text-purple-600 hover:text-purple-700 hover:bg-purple-100"
                  >
                    {isBulkSending ? (
                      <>
                        <Loader2 className="h-3 w-3 animate-spin mr-1" />
                        {bulkProgress ? `${bulkProgress.current}/${bulkProgress.total}` : 'Sending...'}
                      </>
                    ) : (
                      <>
                        <Send className="h-3 w-3 mr-1" />
                        Send All
                      </>
                    )}
                  </Button>
                </TooltipTrigger>
                <TooltipContent>
                  <p>Resend webhooks for all {replies.length} visible leads (3s delay between each)</p>
                </TooltipContent>
              </Tooltip>
            </TooltipProvider>
          )}
          <Badge variant="secondary" className={isMobile ? 'text-[10px] px-1.5 py-0' : ''}>{replies.length}</Badge>
        </div>
      </div>

      {/* Bulk send progress indicator */}
      {bulkProgress && (
        <div className="px-3 py-2 border-b bg-muted/50">
          <div className="flex items-center gap-2 mb-1">
            {bulkProgress.status === 'sending' && (
              <Loader2 className="h-3 w-3 animate-spin text-purple-600" />
            )}
            {bulkProgress.status === 'success' && (
              <CheckCircle2 className="h-3 w-3 text-green-600" />
            )}
            {bulkProgress.status === 'error' && (
              <XCircle className="h-3 w-3 text-red-600" />
            )}
            <span className="text-xs text-muted-foreground truncate flex-1">
              {bulkProgress.propertyName}
            </span>
            <span className="text-xs font-medium">
              {bulkProgress.current}/{bulkProgress.total}
            </span>
          </div>
          <Progress 
            value={(bulkProgress.current / bulkProgress.total) * 100} 
            className="h-1"
          />
        </div>
      )}

      <div 
        ref={scrollContainerRef} 
        className={`flex-1 overflow-auto ${isMobile ? 'p-1' : 'p-2'}`}
        style={{ contain: 'strict' }}
      >
        {replies.length === 0 ? (
          <p className={`text-center text-muted-foreground py-8 ${isMobile ? 'text-xs' : 'text-sm'}`}>No items</p>
        ) : (
          <div
            style={{
              height: `${rowVirtualizer.getTotalSize()}px`,
              width: '100%',
              position: 'relative',
            }}
          >
            {rowVirtualizer.getVirtualItems().map((virtualItem) => {
              const reply = replies[virtualItem.index];
              return (
                <div
                  key={reply.id}
                  style={{
                    position: 'absolute',
                    top: 0,
                    left: 0,
                    width: '100%',
                    height: `${virtualItem.size}px`,
                    transform: `translateY(${virtualItem.start}px)`,
                  }}
                >
                  <KanbanCard
                    reply={reply}
                    onClick={() => onCardClick(reply)}
                    userId={userId}
                    isCompact={isCompact || isMobile}
                    isAdmin={isAdmin}
                    onResendWebhook={isMobile ? undefined : onResendWebhook}
                  />
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Resize handle */}
      {onWidthChange && (
        <div
          className={`absolute top-0 right-0 w-2 h-full cursor-col-resize hover:bg-primary/20 transition-colors flex items-center justify-center group ${
            isResizing ? 'bg-primary/30' : ''
          }`}
          onMouseDown={handleResizeStart}
        >
          <div className="opacity-0 group-hover:opacity-100 transition-opacity">
            <GripVertical className="h-4 w-4 text-muted-foreground" />
          </div>
        </div>
      )}
    </div>
  );
};
