'use client';

import { useEffect, useRef, useState } from 'react';
import { io, type Socket } from 'socket.io-client';

export type RealtimeMessage = {
  id: string;
  conversationId: string;
  senderUserId: string | null;
  clientMessageId: string;
  body: string | null;
  createdAt: string;
  viewer: { isSender: boolean };
};

export type NewMessageEvent = { conversationId: string; message: RealtimeMessage };

/**
 * The Nest gateway lives on the API origin (`/messages` namespace). Session cookies are host-scoped
 * (not port-scoped), so a credentialed cross-port connection authenticates with the same session.
 * Override with NEXT_PUBLIC_API_URL when the API is served from another host.
 */
function resolveSocketOrigin() {
  if (process.env.NEXT_PUBLIC_API_URL) return process.env.NEXT_PUBLIC_API_URL;
  if (typeof window === 'undefined') return '';
  return `${window.location.protocol}//${window.location.hostname}:3001`;
}

/**
 * Subscribes to `message:new` pushes. Returns `connected` so callers can fall back to polling
 * when the socket cannot be established (e.g. API port not reachable from the browser).
 */
export function useMessageSocket(onNewMessage: (event: NewMessageEvent) => void) {
  const [connected, setConnected] = useState(false);
  const handler = useRef(onNewMessage);

  useEffect(() => {
    handler.current = onNewMessage;
  }, [onNewMessage]);

  useEffect(() => {
    const origin = resolveSocketOrigin();
    if (!origin) return;
    const socket: Socket = io(`${origin}/messages`, {
      withCredentials: true,
      transports: ['websocket', 'polling'],
      reconnectionAttempts: 5,
      reconnectionDelayMax: 10_000,
    });

    socket.on('ready', () => setConnected(true));
    socket.on('disconnect', () => setConnected(false));
    socket.on('connect_error', () => setConnected(false));
    socket.on('auth:error', () => setConnected(false));
    socket.on('message:new', (event: NewMessageEvent) => handler.current(event));

    return () => {
      socket.removeAllListeners();
      socket.disconnect();
    };
  }, []);

  return { connected };
}
