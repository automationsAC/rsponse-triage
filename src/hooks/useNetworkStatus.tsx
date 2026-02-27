import { useState, useEffect, useCallback } from "react";

interface NetworkStatus {
  isOnline: boolean;
  wasOffline: boolean;
  lastOnlineAt: Date | null;
}

/**
 * Hook to monitor network connectivity status
 * Useful for distinguishing between network issues and extension blocks
 */
export const useNetworkStatus = () => {
  const [status, setStatus] = useState<NetworkStatus>({
    isOnline: typeof navigator !== 'undefined' ? navigator.onLine : true,
    wasOffline: false,
    lastOnlineAt: null
  });

  const handleOnline = useCallback(() => {
    console.log('Network status: Online');
    setStatus(prev => ({
      isOnline: true,
      wasOffline: !prev.isOnline ? true : prev.wasOffline,
      lastOnlineAt: new Date()
    }));
  }, []);

  const handleOffline = useCallback(() => {
    console.log('Network status: Offline');
    setStatus(prev => ({
      ...prev,
      isOnline: false
    }));
  }, []);

  useEffect(() => {
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [handleOnline, handleOffline]);

  const clearWasOffline = useCallback(() => {
    setStatus(prev => ({ ...prev, wasOffline: false }));
  }, []);

  return {
    isOnline: status.isOnline,
    wasOffline: status.wasOffline,
    lastOnlineAt: status.lastOnlineAt,
    clearWasOffline
  };
};
