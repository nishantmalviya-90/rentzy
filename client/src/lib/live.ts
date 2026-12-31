import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { io, type Socket } from 'socket.io-client';
import { api } from './api.ts';
import { useAuth } from './auth.tsx';
import { useToast } from './toast.tsx';

let socket: Socket | undefined;
const typingListeners = new Set<(typing: { conversationId: number; name: string }) => void>();

/** Keeps every open screen fresh. The server says what changed, and the page loads it again through the API. */
export function useLiveUpdates() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const showToast = useToast();
  const userId = user?.id;

  useEffect(() => {
    if (!userId) return;
    // On the live site the API has its own address. The login cookie does not go there, so a short pass is used.
    const live = io(import.meta.env.VITE_API_ORIGIN || undefined, {
      auth: (ready) => api.get<{ pass: string }>('/auth/socket-pass').then(ready, () => ready({})),
    });
    socket = live;
    let retry: ReturnType<typeof setTimeout>;
    let connectedBefore = false;
    live.on('connect', () => {
      // Catch up on anything that changed while we were offline
      if (connectedBefore) queryClient.invalidateQueries();
      connectedBefore = true;
    });
    // Socket.IO retries lost connections by itself, but not after a failed login check
    live.on('connect_error', () => {
      if (!live.active) retry = setTimeout(() => live.connect(), 5000);
    });
    live.on('changed', (topics: string[]) => {
      for (const topic of topics) queryClient.invalidateQueries({ queryKey: [topic] });
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
    });
    live.on('notification', ({ text, link }: { text: string; link: string }) => {
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
      if (window.location.pathname !== link) showToast(text, { to: link });
    });
    live.on('typing', (typing) => typingListeners.forEach((listener) => listener(typing)));
    return () => {
      clearTimeout(retry);
      live.disconnect();
    };
  }, [userId, queryClient, showToast]);
}

let lastSent = 0;
/** Tells the other person that we are typing, at most once every two seconds. */
export function sendTyping(conversationId: number) {
  if (Date.now() - lastSent < 2000) return;
  lastSent = Date.now();
  socket?.emit('typing', conversationId);
}

/** The name of the person typing in this chat, or null. */
export function useTyping(conversationId: number) {
  const [name, setName] = useState<string | null>(null);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const listener = (typing: { conversationId: number; name: string }) => {
      if (typing.conversationId !== conversationId) return;
      setName(typing.name);
      clearTimeout(timer);
      timer = setTimeout(() => setName(null), 3500);
    };
    typingListeners.add(listener);
    return () => {
      typingListeners.delete(listener);
      clearTimeout(timer);
      setName(null);
    };
  }, [conversationId]);
  return name;
}
