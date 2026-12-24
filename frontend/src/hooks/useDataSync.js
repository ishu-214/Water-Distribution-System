import { useEffect, useRef } from 'react';

const SYNC_EVENT = 'leakvision:data-changed';

export function notifyDataChanged(detail = {}) {
  window.dispatchEvent(new CustomEvent(SYNC_EVENT, { detail }));
}

/**
 * Subscribe a page's data loader to:
 * 1. Immediate local mutation events (POST/PUT/PATCH/DELETE via Axios)
 * 2. Real-time Server-Sent Events (/api/events) from the Express backend
 * 3. Periodic fallback polling (15s)
 */
export function useDataSync(onSync, intervalMs = 15000) {
  const callbackRef = useRef(onSync);
  callbackRef.current = onSync;

  useEffect(() => {
    const handleLocalEvent = () => callbackRef.current();
    window.addEventListener(SYNC_EVENT, handleLocalEvent);

    let eventSource = null;
    const token = localStorage.getItem('wl_token');
    if (token && typeof EventSource !== 'undefined') {
      eventSource = new EventSource(`/api/events?token=${encodeURIComponent(token)}`);
      eventSource.addEventListener('data-changed', () => {
        callbackRef.current();
      });
    }

    const timer = setInterval(() => {
      callbackRef.current();
    }, intervalMs);

    return () => {
      window.removeEventListener(SYNC_EVENT, handleLocalEvent);
      if (eventSource) eventSource.close();
      clearInterval(timer);
    };
  }, [intervalMs]);
}
