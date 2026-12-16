import { useEffect, useState } from 'react';
import { io } from 'socket.io-client';

let sharedSocket = null;
let refCount = 0;

function getSocketBaseUrl() {
  const apiUrl = import.meta.env.VITE_API_URL || '';
  if (apiUrl.startsWith('http')) {
    return apiUrl.replace(/\/api\/?$/, '');
  }
  return undefined;
}

export function acquireSocket() {
  const token = typeof window !== 'undefined' ? localStorage.getItem('secondserve_token') : null;
  if (!sharedSocket) {
    sharedSocket = io(getSocketBaseUrl(), {
      withCredentials: true,
      auth: token ? { token } : undefined,
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionDelay: 1500,
    });
  } else if (token && sharedSocket.auth?.token !== token) {
    sharedSocket.auth = { token };
    if (sharedSocket.connected) {
      sharedSocket.disconnect().connect();
    }
  }
  refCount += 1;
  return sharedSocket;
}

export function releaseSocket() {
  refCount = Math.max(0, refCount - 1);
  if (refCount === 0 && sharedSocket) {
    sharedSocket.disconnect();
    sharedSocket = null;
  }
}

export function useSocket({ enabled = true, orderId = null, listingId = null, onReconnect = null } = {}) {
  const [connected, setConnected] = useState(false);

  useEffect(() => {
    if (!enabled) return undefined;
    const sock = acquireSocket();

    const handleConnect = () => {
      setConnected(true);
      if (orderId) sock.emit('subscribe:order', orderId);
      if (listingId) sock.emit('subscribe:listing', listingId);
      if (onReconnect) onReconnect();
    };
    const handleDisconnect = () => setConnected(false);

    setConnected(sock.connected);
    if (sock.connected) {
      if (orderId) sock.emit('subscribe:order', orderId);
      if (listingId) sock.emit('subscribe:listing', listingId);
    }

    sock.on('connect', handleConnect);
    sock.on('disconnect', handleDisconnect);

    return () => {
      sock.off('connect', handleConnect);
      sock.off('disconnect', handleDisconnect);
      if (orderId) sock.emit('unsubscribe:order', orderId);
      if (listingId) sock.emit('unsubscribe:listing', listingId);
      releaseSocket();
    };
  }, [enabled, orderId, listingId, onReconnect]);

  return { socket: sharedSocket, connected };
}

export function useSocketEvent(eventName, handler, enabled = true) {
  useEffect(() => {
    if (!enabled || !eventName || !handler) return undefined;
    const sock = acquireSocket();
    sock.on(eventName, handler);
    return () => {
      sock.off(eventName, handler);
      releaseSocket();
    };
  }, [eventName, handler, enabled]);
}
