import { useEffect, useRef } from 'react';

const SYNC_EVENT = 'leakvision:data-changed';
const subscribers = new Set();

let sharedSource = null;
let sharedToken = null;
let reconnectTimer = null;
let reconnectAttempt = 0;
let hasConnectedOnce = false;

function notifySubscribers() {
  for (const cb of subscribers) {
    try {
      cb();
    } catch {
      // ignore subscriber callback errors
    }
  }
}

function closeSharedSource() {
  if (reconnectTimer) {
    clearTimeout(reconnectTimer);
    reconnectTimer = null;
  }
  if (sharedSource) {
    sharedSource.close();
    sharedSource = null;
  }
  sharedToken = null;
}

function ensureSharedSource() {
  if (typeof EventSource === 'undefined' || subscribers.size === 0) return;

  const token = localStorage.getItem('wl_token');
  if (!token) {
    closeSharedSource();
    return;
  }

  if (sharedSource && sharedToken === token && sharedSource.readyState !== EventSource.CLOSED) {
    return;
  }

  closeSharedSource();
  sharedToken = token;

  const source = new EventSource('/api/events', { withCredentials: true });
  sharedSource = source;

  source.addEventListener('connected', () => {
    const isReconnect = hasConnectedOnce;
    hasConnectedOnce = true;
    reconnectAttempt = 0;
    if (isReconnect) {
      notifySubscribers();
    }
  });

  source.addEventListener('data-changed', () => {
    notifySubscribers();
  });

  source.onerror = () => {
    if (sharedSource !== source) return;
    source.close();
    sharedSource = null;

    if (subscribers.size === 0 || !localStorage.getItem('wl_token')) {
      return;
    }

    const delay = Math.min(10000, 3000 + reconnectAttempt * 2000);
    reconnectAttempt += 1;
    reconnectTimer = setTimeout(() => {
      reconnectTimer = null;
      ensureSharedSource();
    }, delay);
  };
}

export function notifyDataChanged(detail = {}) {
  window.dispatchEvent(new CustomEvent(SYNC_EVENT, { detail }));
}

/**
 * Subscribe a page's data loader to:
 * 1. Immediate local mutation events (POST/PUT/PATCH/DELETE via Axios)
 * 2. Shared real-time Server-Sent Events (/api/events) from the Express backend
 * 3. Periodic fallback polling (15s)
 */
export function useDataSync(onSync, intervalMs = 15000) {
  const callbackRef = useRef(onSync);
  callbackRef.current = onSync;

  useEffect(() => {
    const handler = () => callbackRef.current();
    subscribers.add(handler);
    window.addEventListener(SYNC_EVENT, handler);
    ensureSharedSource();

    const timer = setInterval(() => {
      callbackRef.current();
    }, intervalMs);

    return () => {
      window.removeEventListener(SYNC_EVENT, handler);
      subscribers.delete(handler);
      clearInterval(timer);
      if (subscribers.size === 0) {
        hasConnectedOnce = false;
        closeSharedSource();
      }
    };
  }, [intervalMs]);
}
