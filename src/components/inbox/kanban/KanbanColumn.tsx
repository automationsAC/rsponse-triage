import { useState, useCallback, useRef } from "react";
import { useDroppable } from "@dnd-kit/core";
import { useVirtualizer } from "@tanstack/react-virtual";
import { KanbanCard } from "./KanbanCard";
import { Badge } from "@/components/ui/badge";
import { GripVertical } from "lucide-react";
import { Reply } from "@/hooks/useInboxData";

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
  onWidthChange
}: KanbanColumnProps) => {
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
          <Badge variant="secondary" className={isMobile ? 'text-[10px] px-1.5 py-0' : ''}>{replies.length}</Badge>
        </div>
      </div>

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
