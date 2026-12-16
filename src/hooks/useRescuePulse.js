import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Rescue Pulse: lightweight live polling hook that automatically refreshes
 * availability, stock, and dashboard metrics on an interval and exposes manual refresh.
 */
export function useRescuePulse(fetcher, intervalMs = 8000, enabled = true) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [lastSyncedAt, setLastSyncedAt] = useState(null);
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
    return () => clearInterval(id);
  }, [enabled, intervalMs, refresh]);

  return { data, loading, error, lastSyncedAt, refresh };
}
