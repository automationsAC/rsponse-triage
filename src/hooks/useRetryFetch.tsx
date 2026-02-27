import { useCallback, useRef } from "react";

interface RetryOptions {
  maxRetries?: number;
  baseDelay?: number;
  maxDelay?: number;
  onRetry?: (attempt: number, error: Error) => void;
}

interface RetryResult<T> {
  data: T | null;
  error: Error | null;
  attempts: number;
  wasRetried: boolean;
  errorType: 'network' | 'extension_blocked' | 'timeout' | 'server' | 'unknown' | null;
}

/**
 * Detects if an error is likely caused by a browser extension blocking the request
 */
export const isExtensionBlockedError = (error: Error): boolean => {
  const message = error.message?.toLowerCase() || '';
  const name = error.name?.toLowerCase() || '';
  
  // Common patterns for extension-blocked requests
  return (
    message.includes('failed to fetch') ||
    message.includes('network request failed') ||
    message.includes('networkerror') ||
    message.includes('load failed') ||
    (name === 'typeerror' && message.includes('fetch')) ||
    message.includes('blocked by client') ||
    message.includes('err_blocked_by_client')
  );
};

/**
 * Detects if the browser is currently offline
 */
export const isOffline = (): boolean => {
  return typeof navigator !== 'undefined' && !navigator.onLine;
};

/**
 * Classifies the error type for better user messaging
 */
export const classifyError = (error: Error): 'network' | 'extension_blocked' | 'timeout' | 'server' | 'unknown' => {
  const message = error.message?.toLowerCase() || '';
  
  if (isOffline()) {
    return 'network';
  }
  
  if (message.includes('timeout') || message.includes('timed out')) {
    return 'timeout';
  }
  
  if (isExtensionBlockedError(error)) {
    return 'extension_blocked';
  }
  
  if (message.includes('500') || message.includes('502') || message.includes('503') || message.includes('504')) {
    return 'server';
  }
  
  return 'unknown';
};

/**
 * Returns a user-friendly error message based on error type
 */
export const getErrorMessage = (errorType: RetryResult<unknown>['errorType']): string => {
  switch (errorType) {
    case 'network':
      return 'Network connection lost. Please check your internet connection.';
    case 'extension_blocked':
      return 'Request blocked. Try disabling browser extensions or use incognito mode.';
    case 'timeout':
      return 'Request timed out. The server is taking too long to respond.';
    case 'server':
      return 'Server error. Please try again in a moment.';
    default:
      return 'An unexpected error occurred. Please try again.';
  }
};

const sleep = (ms: number): Promise<void> => new Promise(resolve => setTimeout(resolve, ms));

/**
 * Hook for retrying async operations with exponential backoff
 */
export const useRetryFetch = () => {
  const abortControllerRef = useRef<AbortController | null>(null);

  const executeWithRetry = useCallback(async <T,>(
    operation: (signal?: AbortSignal) => Promise<T>,
    options: RetryOptions = {}
  ): Promise<RetryResult<T>> => {
    const {
      maxRetries = 3,
      baseDelay = 500,
      maxDelay = 4000,
      onRetry
    } = options;

    let lastError: Error | null = null;
    let attempts = 0;

    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
    abortControllerRef.current = new AbortController();
    const signal = abortControllerRef.current.signal;

    for (let attempt = 0; attempt < maxRetries; attempt++) {
      attempts = attempt + 1;

      try {
        if (isOffline()) {
          throw new Error('Network offline');
        }

        const result = await operation(signal);
        
        return {
          data: result,
          error: null,
          attempts,
          wasRetried: attempt > 0,
          errorType: null
        };
      } catch (error) {
        lastError = error as Error;
        
        if (signal.aborted) {
          break;
        }

        if (attempt < maxRetries - 1) {
          const delay = Math.min(baseDelay * Math.pow(2, attempt), maxDelay);
          console.log(`Retry attempt ${attempt + 1}/${maxRetries} after ${delay}ms`, error);
          
          if (onRetry) {
            onRetry(attempt + 1, error as Error);
          }

          await sleep(delay);
        }
      }
    }

    const errorType = lastError ? classifyError(lastError) : 'unknown';

    return {
      data: null,
      error: lastError,
      attempts,
      wasRetried: attempts > 1,
      errorType
    };
  }, []);

  const cancel = useCallback(() => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
  }, []);

  return { executeWithRetry, cancel };
};

/**
 * Standalone retry function for use outside of React components
 */
export const retryWithBackoff = async <T,>(
  operation: () => Promise<T>,
  options: RetryOptions = {}
): Promise<RetryResult<T>> => {
  const {
    maxRetries = 3,
    baseDelay = 500,
    maxDelay = 4000,
    onRetry
  } = options;

  let lastError: Error | null = null;
  let attempts = 0;

  for (let attempt = 0; attempt < maxRetries; attempt++) {
    attempts = attempt + 1;

    try {
      if (isOffline()) {
        throw new Error('Network offline');
      }

      const result = await operation();
      
      return {
        data: result,
        error: null,
        attempts,
        wasRetried: attempt > 0,
        errorType: null
      };
    } catch (error) {
      lastError = error as Error;

      if (attempt < maxRetries - 1) {
        const delay = Math.min(baseDelay * Math.pow(2, attempt), maxDelay);
        console.log(`Retry attempt ${attempt + 1}/${maxRetries} after ${delay}ms`, error);
        
        if (onRetry) {
          onRetry(attempt + 1, error as Error);
        }

        await sleep(delay);
      }
    }
  }

  const errorType = lastError ? classifyError(lastError) : 'unknown';

  return {
    data: null,
    error: lastError,
    attempts,
    wasRetried: attempts > 1,
    errorType
  };
};
