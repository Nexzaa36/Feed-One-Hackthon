import { useCallback, useEffect, useRef, useState } from 'react';
import { acquireSocket, releaseSocket } from './useSocket';

/**
 * Rescue Pulse: real-time Socket.IO + SSE updates backed by lightweight interval polling.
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

    const sock = acquireSocket();
    const handleLiveUpdate = () => refresh({ silent: true });
    const handleConnect = () => {
      setSseConnected(true);
      refresh({ silent: true });
    };
    const handleDisconnect = () => setSseConnected(false);

    if (sock.connected) setSseConnected(true);
    sock.on('connect', handleConnect);
    sock.on('disconnect', handleDisconnect);
    sock.on('stock:updated', handleLiveUpdate);
    sock.on('reservation:created', handleLiveUpdate);
    sock.on('reservation:updated', handleLiveUpdate);
    sock.on('reservation:expired', handleLiveUpdate);
    sock.on('extension:requested', handleLiveUpdate);
    sock.on('extension:approved', handleLiveUpdate);
    sock.on('extension:rejected', handleLiveUpdate);
    sock.on('delivery:assigned', handleLiveUpdate);
    sock.on('delivery:status', handleLiveUpdate);
    sock.on('order:completed', handleLiveUpdate);

    let es = null;
    if (typeof EventSource !== 'undefined') {
      const apiBase = import.meta.env.VITE_API_URL || '/api';
      es = new EventSource(`${apiBase}/events/stream`, { withCredentials: true });
      es.addEventListener('connected', () => setSseConnected(true));
      es.addEventListener('rescue_update', handleLiveUpdate);
    }

    return () => {
      clearInterval(id);
      sock.off('connect', handleConnect);
      sock.off('disconnect', handleDisconnect);
      sock.off('stock:updated', handleLiveUpdate);
      sock.off('reservation:created', handleLiveUpdate);
      sock.off('reservation:updated', handleLiveUpdate);
      sock.off('reservation:expired', handleLiveUpdate);
      sock.off('extension:requested', handleLiveUpdate);
      sock.off('extension:approved', handleLiveUpdate);
      sock.off('extension:rejected', handleLiveUpdate);
      sock.off('delivery:assigned', handleLiveUpdate);
      sock.off('delivery:status', handleLiveUpdate);
      sock.off('order:completed', handleLiveUpdate);
      releaseSocket();
      if (es) es.close();
    };
  }, [enabled, intervalMs, refresh]);

  return { data, loading, error, lastSyncedAt, sseConnected, refresh };
}
