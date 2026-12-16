import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Rescue Pulse: subscribes to real-time Server-Sent Events (/api/events/stream)
 * for instant updates across browser tabs, backed by lightweight interval polling.
 */
export function useRescuePulse(fetcher, intervalMs = 12000, enabled = true) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [lastSyncedAt, setLastSyncedAt] = useState(null);
  const [sseConnected, setSseConnected] = useState(false);
  const fetcherRef = useRef(fetcher);
  fetcherRef.current = fetcher;

  const refresh = useCallback(async ({ silent = false } = {}) => {
    if (!silent) setLoading(true);
    try {
      const result = await fetcherRef.current();
      setData(result);
      setError(null);
      setLastSyncedAt(new Date());
      return result;
    } catch (err) {
      setError(err.message || 'Unable to sync live feed.');
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!enabled) return undefined;
    refresh();
    const id = setInterval(() => {
      refresh({ silent: true });
    }, intervalMs);

    let es = null;
    if (typeof EventSource !== 'undefined') {
      const apiBase = import.meta.env.VITE_API_URL || '/api';
      es = new EventSource(`${apiBase}/events/stream`, { withCredentials: true });
      es.addEventListener('connected', () => setSseConnected(true));
      es.addEventListener('rescue_update', () => {
        refresh({ silent: true });
      });
      es.onerror = () => setSseConnected(false);
    }

    return () => {
      clearInterval(id);
      if (es) es.close();
    };
  }, [enabled, intervalMs, refresh]);

  return { data, loading, error, lastSyncedAt, sseConnected, refresh };
}
