import { useEffect, useState } from "react";

interface UseSmartPollingProps {
  baseInterval: number; // Base polling interval in ms
  isDialogOpen?: boolean; // Pause when dialog is open
  enabled?: boolean; // Enable/disable polling
}

export const useSmartPolling = ({
  baseInterval,
  isDialogOpen = false,
  enabled = true,
}: UseSmartPollingProps) => {
  const [isPageVisible, setIsPageVisible] = useState(true);

  // Track page visibility
  useEffect(() => {
    const handleVisibilityChange = () => {
      setIsPageVisible(!document.hidden);
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, []);

  // Calculate effective polling interval - returns number or false
  const getPollingInterval = (): number | false => {
    if (!enabled) return false;
    if (isDialogOpen) return false; // Pause when dialog open
    if (!isPageVisible) return baseInterval * 2; // Slower polling when page hidden
    return baseInterval;
  };

  return {
    pollingInterval: getPollingInterval(),
    isPageVisible,
    isPaused: isDialogOpen || !enabled,
  };
};
