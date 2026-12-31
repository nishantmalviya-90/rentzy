import { useSyncExternalStore } from 'react';
import type { Range } from './types.ts';

/** A small list that is saved in the browser and shared by every component that shows it. */
function savedList<T>(key: string) {
  const listeners = new Set<() => void>();
  let items: T[] = read();
  function read(): T[] {
    try {
      const value = JSON.parse(localStorage.getItem(key) ?? '[]');
      return Array.isArray(value) ? value : [];
    } catch {
      return [];
    }
  }
  const tell = () => listeners.forEach((listener) => listener());
  // Another tab changed the list
  window.addEventListener('storage', (event) => {
    if (event.key !== key) return;
    items = read();
    tell();
  });
  return {
    get: () => items,
    set(next: T[]) {
      items = next;
      try {
        localStorage.setItem(key, JSON.stringify(next));
      } catch {
        // Storage can be blocked in private mode. The list still works until the tab closes.
      }
      tell();
    },
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

export interface CartItem extends Range {
  listingId: number;
}
const sameItem = (a: CartItem, b: CartItem) => a.listingId === b.listingId && a.start === b.start && a.end === b.end;
const cartStore = savedList<CartItem>('cart');
export const useCart = () => useSyncExternalStore(cartStore.subscribe, cartStore.get);
export const cart = {
  add: (item: CartItem) => cartStore.set([...cartStore.get().filter((i) => !sameItem(i, item)), item]),
  remove: (item: CartItem) => cartStore.set(cartStore.get().filter((i) => !sameItem(i, item))),
  clear: () => cartStore.set([]),
};

export const COMPARE_MAX = 3;
const compareStore = savedList<number>('compare');
export const useCompare = () => useSyncExternalStore(compareStore.subscribe, compareStore.get);
export const compare = {
  /** Returns false when the list is already full. */
  toggle(id: number) {
    const list = compareStore.get();
    if (list.includes(id)) compareStore.set(list.filter((i) => i !== id));
    else if (list.length >= COMPARE_MAX) return false;
    else compareStore.set([...list, id]);
    return true;
  },
  clear: () => compareStore.set([]),
};
