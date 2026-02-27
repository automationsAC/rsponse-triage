import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { RefreshCw, Clock } from "lucide-react";
import { formatDistanceToNow } from "date-fns";

interface RefreshIndicatorProps {
  lastUpdated?: number | null;
  pendingUpdates?: number;
  onRefresh: () => void;
  isRefreshing?: boolean;
}

export const RefreshIndicator = ({
  lastUpdated,
  pendingUpdates = 0,
  onRefresh,
  isRefreshing = false,
}: RefreshIndicatorProps) => {
  return (
    <div className="flex items-center gap-3">
      {lastUpdated && (
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <Clock className="h-4 w-4" />
          <span>
            Updated {formatDistanceToNow(lastUpdated, { addSuffix: true })}
          </span>
        </div>
      )}
      
      {pendingUpdates > 0 && (
        <Badge variant="secondary" className="animate-pulse">
          {pendingUpdates} new update{pendingUpdates > 1 ? "s" : ""}
        </Badge>
      )}
      
      <Button
        variant="outline"
        size="sm"
        onClick={onRefresh}
        disabled={isRefreshing}
      >
        <RefreshCw className={`h-4 w-4 mr-2 ${isRefreshing ? "animate-spin" : ""}`} />
        Refresh
      </Button>
    </div>
  );
};
