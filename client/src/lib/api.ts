import { useSyncExternalStore } from 'react';

export class ApiError extends Error {
  status: number;
  field?: string;
  constructor(status: number, message: string, field?: string) {
    super(message);
    this.status = status;
    this.field = field;
  }
}

// ---- The free server sleeps when nobody visits and needs up to a minute to wake. This tells the page to say so. ----
let waking = false;
const listeners = new Set<() => void>();
function setWaking(value: boolean) {
  if (waking === value) return;
  waking = value;
  listeners.forEach((listener) => listener());
}
export const useServerWaking = () =>
  useSyncExternalStore((listener) => { listeners.add(listener); return () => listeners.delete(listener); }, () => waking);

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const GIVE_UP_AFTER = 80_000;

async function send<T>(method: string, path: string, body?: unknown): Promise<T> {
  const isFile = body instanceof Blob;
  const started = Date.now();
  // Show the "waking up" note when an answer takes unusually long
  const slow = method === 'GET' ? setTimeout(() => setWaking(true), 3500) : undefined;
  try {
    for (;;) {
      const response = await fetch(`/api${path}`, {
        method,
        headers: body === undefined ? undefined : { 'Content-Type': isFile ? body.type : 'application/json' },
        body: body === undefined ? undefined : isFile ? body : JSON.stringify(body),
      }).catch(() => null);
      if (response?.status === 204) return undefined as T;
      const data = await response?.json().catch(() => null);
      if (response?.ok && data) return data as T;
      if (data?.error) throw new ApiError(response!.status, data.error, data.field);
      // No proper answer: the server is asleep or restarting. Reading is safe to repeat, writing is not.
      if (method !== 'GET' || !navigator.onLine || Date.now() - started > GIVE_UP_AFTER) {
        throw new ApiError(0, 'Could not reach the server. Check your internet connection and try again.');
      }
      setWaking(true);
      await wait(2500);
    }
  } finally {
    clearTimeout(slow);
    setWaking(false);
  }
}

export const api = {
  get: <T>(path: string) => send<T>('GET', path),
  post: <T = void>(path: string, body?: unknown) => send<T>('POST', path, body),
  put: <T = void>(path: string, body?: unknown) => send<T>('PUT', path, body),
  delete: (path: string) => send<void>('DELETE', path),
};
