import { useEffect, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { RefreshCw, CheckCircle2, AlertCircle, WifiOff, ShieldAlert } from "lucide-react";
import { formatDistanceToNow } from "date-fns";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";

type SyncErrorType = 'network' | 'extension_blocked' | 'timeout' | 'server' | 'unknown' | null;

interface SyncStatusIndicatorProps {
  lastSyncTime?: Date;
  isSyncing?: boolean;
  syncError?: string | null;
  syncErrorType?: SyncErrorType;
  retryAttempt?: number;
  maxRetries?: number;
}

const getErrorHint = (errorType: SyncErrorType): string => {
  switch (errorType) {
    case 'network':
      return 'Check your internet connection';
    case 'extension_blocked':
      return 'Try disabling browser extensions or use incognito mode';
    case 'timeout':
      return 'The server is taking too long. Try again in a moment.';
    case 'server':
      return 'Server issue. Please try again later.';
    default:
      return 'Click to retry sync';
  }
};

export const SyncStatusIndicator = ({ 
  lastSyncTime, 
  isSyncing = false,
  syncError = null,
  syncErrorType = null,
  retryAttempt = 0,
  maxRetries = 3
}: SyncStatusIndicatorProps) => {
  const [timeAgo, setTimeAgo] = useState<string>("");

  useEffect(() => {
    if (!lastSyncTime) return;

    const updateTimeAgo = () => {
      setTimeAgo(formatDistanceToNow(lastSyncTime, { addSuffix: true }));
    };

    updateTimeAgo();
    const interval = setInterval(updateTimeAgo, 30000);

    return () => clearInterval(interval);
  }, [lastSyncTime]);

  if (isSyncing) {
    const syncText = retryAttempt > 0 
      ? `Retrying... (${retryAttempt}/${maxRetries})`
      : "Syncing...";
    
    return (
      <Badge variant="secondary" className="gap-2">
        <RefreshCw className="h-3 w-3 animate-spin" />
        <span className="text-xs">{syncText}</span>
      </Badge>
    );
  }

  if (syncError) {
    const isExtensionError = syncErrorType === 'extension_blocked';
    const isNetworkError = syncErrorType === 'network';
    const hint = getErrorHint(syncErrorType);
    
    const Icon = isNetworkError ? WifiOff : isExtensionError ? ShieldAlert : AlertCircle;
    
    return (
      <Tooltip>
        <TooltipTrigger asChild>
          <Badge variant="destructive" className="gap-2 cursor-help">
            <Icon className="h-3 w-3" />
            <span className="text-xs">
              {isNetworkError ? 'Offline' : isExtensionError ? 'Blocked' : 'Sync failed'}
            </span>
          </Badge>
        </TooltipTrigger>
        <TooltipContent side="bottom" className="max-w-xs">
          <p className="text-sm">{hint}</p>
        </TooltipContent>
      </Tooltip>
    );
  }

  if (lastSyncTime) {
    return (
      <Badge variant="outline" className="gap-2">
        <CheckCircle2 className="h-3 w-3 text-green-500" />
        <span className="text-xs">Synced {timeAgo}</span>
      </Badge>
    );
  }

  return null;
};
