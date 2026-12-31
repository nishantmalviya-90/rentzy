import { AnimatePresence, motion } from 'motion/react';
import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from 'react';

interface Toast {
  id: number;
  text: string;
  tone: 'info' | 'error';
  to?: string;
}
type Show = (text: string, options?: { tone?: Toast['tone']; to?: string }) => void;
const ToastContext = createContext<Show>(() => {});
export const useToast = () => useContext(ToastContext);

export function ToastProvider({ children, onOpen }: { children: ReactNode; onOpen: (to: string) => void }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const nextId = useRef(1);
  const close = (id: number) => setToasts((list) => list.filter((t) => t.id !== id));

  const show = useCallback<Show>((text, { tone = 'info', to } = {}) => {
    const id = nextId.current++;
    setToasts((list) => [...list.slice(-2), { id, text, tone, to }]);
    setTimeout(() => close(id), tone === 'error' ? 7000 : 4500);
  }, []);

  return (
    <ToastContext value={show}>
      {children}
      <div aria-live="polite" className="pointer-events-none fixed inset-x-4 bottom-24 z-50 flex flex-col items-center gap-2 md:bottom-6">
        <AnimatePresence>
          {toasts.map((toast) => (
            <motion.div
              key={toast.id}
              layout
              initial={{ opacity: 0, y: 24, scale: 0.95 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className={`pointer-events-auto max-w-md rounded-2xl px-5 py-3 font-medium shadow-xl ${toast.tone === 'error' ? 'bg-bad-soft text-bad' : 'bg-ink text-page'}`}
            >
              {toast.text}
              {toast.to && (
                <button type="button" onClick={() => { close(toast.id); onOpen(toast.to!); }} className="ml-3 font-bold underline underline-offset-4">View</button>
              )}
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </ToastContext>
  );
}
