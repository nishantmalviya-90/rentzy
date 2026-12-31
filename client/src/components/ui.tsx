import { Star, X } from 'lucide-react';
import { animate, useReducedMotion } from 'motion/react';
import { useEffect, useRef, type ComponentProps, type ReactNode } from 'react';
import { rupees, STATUS } from '../lib/format.ts';
import { SITE } from '../lib/site.ts';
import type { BookingStatus } from '../lib/types.ts';

const BUTTON = {
  primary: 'aurora bg-[length:140%_100%] hover:bg-[position:100%_0]',
  peach: 'bg-peach text-on-peach hover:brightness-105',
  outline: 'border border-line bg-surface text-ink hover:border-brand hover:text-brand',
  ghost: 'text-muted hover:bg-sunk hover:text-ink',
  danger: 'bg-bad-soft text-bad hover:brightness-95',
};
/** Shared look for buttons and for links that act like buttons. */
export const buttonClass = (kind: keyof typeof BUTTON = 'primary', extra = '') =>
  `inline-flex min-h-12 items-center justify-center gap-2 rounded-2xl px-5 font-semibold transition-[background-position,background-color,color,border-color,filter,transform] duration-300 active:scale-[0.97] active:duration-75 disabled:opacity-50 disabled:active:scale-100 ${BUTTON[kind]} ${extra}`;

export function Button({ kind, className, busy, children, ...props }: ComponentProps<'button'> & { kind?: keyof typeof BUTTON; busy?: boolean }) {
  return (
    <button type="button" {...props} disabled={busy || props.disabled} aria-busy={busy} className={buttonClass(kind, className)}>
      {busy && <span aria-hidden className="size-4 animate-spin rounded-full border-2 border-current border-t-transparent" />}
      {children}
    </button>
  );
}

export function IconButton({ label, className = '', children, ...props }: ComponentProps<'button'> & { label: string }) {
  return (
    <button type="button" aria-label={label} title={label} {...props} className={`relative grid size-11 shrink-0 place-items-center rounded-2xl text-ink transition-[background-color,transform] hover:bg-sunk active:scale-90 ${className}`}>
      {children}
    </button>
  );
}

export const inputClass =
  'w-full min-h-12 rounded-xl border border-line bg-surface px-4 py-2.5 text-ink placeholder:text-muted transition-colors hover:border-muted focus:border-brand';

export function Field({ label, hint, error, id, children }: { label: string; hint?: string; error?: string; id: string; children: ReactNode }) {
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block font-semibold">{label}</label>
      {children}
      {error ? <p id={`${id}-note`} role="alert" className="mt-1.5 text-bad">{error}</p> : hint && <p id={`${id}-note`} className="mt-1.5 text-muted">{hint}</p>}
    </div>
  );
}

export function Select({ label, options, hideLabel, className = '', ...props }: ComponentProps<'select'> & { label: string; hideLabel?: boolean; options: [value: string, text: string][] }) {
  return (
    <label className={`block ${className}`}>
      <span className={hideLabel ? 'sr-only' : 'mb-1.5 block font-semibold'}>{label}</span>
      <select {...props} className={`${inputClass} truncate pr-2`}>
        {options.map(([value, text]) => <option key={value} value={value}>{text}</option>)}
      </select>
    </label>
  );
}

/** A window on large screens and a sheet from the bottom on phones. The browser handles focus and the Escape key. */
export function Modal({ open, onClose, title, children, wide }: { open: boolean; onClose: () => void; title: string; children: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current!;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);
  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(event) => event.target === ref.current && onClose()}
      aria-label={title}
      className={`mx-auto mt-auto mb-0 max-h-[92dvh] w-full overflow-y-auto rounded-t-3xl bg-surface text-ink shadow-2xl sm:my-auto sm:rounded-3xl ${wide ? 'max-w-3xl' : 'max-w-lg'}`}
    >
      {open && (
        <div className="p-5 sm:p-7">
          <div className="mb-4 flex items-start justify-between gap-4">
            <h2 className="pt-1.5 text-2xl">{title}</h2>
            <IconButton label="Close" onClick={onClose}><X className="size-5" /></IconButton>
          </div>
          {children}
        </div>
      )}
    </dialog>
  );
}

const TONE: Record<BookingStatus, string> = {
  requested: 'bg-warn-soft text-warn',
  accepted: 'bg-brand-soft text-brand',
  active: 'bg-good-soft text-good',
  disputed: 'bg-bad-soft text-bad',
  completed: 'bg-sunk text-ink',
  rejected: 'bg-sunk text-muted',
  cancelled: 'bg-sunk text-muted',
};
export const StatusChip = ({ value }: { value: BookingStatus }) => <Chip tone={TONE[value]}>{STATUS[value]}</Chip>;
export const Chip = ({ tone = 'bg-sunk text-ink', children }: { tone?: string; children: ReactNode }) => (
  <span className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-0.5 text-base font-semibold whitespace-nowrap ${tone}`}>{children}</span>
);

export function Rating({ value, count }: { value: number; count?: number }) {
  if (!value) return <span className="text-muted">New</span>;
  return (
    <span className="inline-flex items-center gap-1 whitespace-nowrap">
      <Star aria-hidden className="size-4 fill-current text-star" />
      <span className="sr-only">Rated</span><b className="font-semibold">{value.toFixed(1)}</b>
      {count !== undefined && <span className="text-muted">({count})</span>}
    </span>
  );
}

export function Avatar({ name, className = 'size-11' }: { name: string; className?: string }) {
  const initials = name.split(' ').map((part) => part[0]).slice(0, 2).join('').toUpperCase();
  return <span aria-hidden className={`aurora grid shrink-0 place-items-center rounded-full text-sm font-bold ${className}`}>{initials}</span>;
}

export function Notice({ title, children, action }: { title: string; children: ReactNode; action?: ReactNode }) {
  return (
    <div className="mx-auto max-w-lg px-4 py-16 text-center">
      <h2 className="text-2xl">{title}</h2>
      <p className="mt-2 text-muted">{children}</p>
      {action && <div className="mt-6 flex flex-wrap justify-center gap-3">{action}</div>}
    </div>
  );
}
export const LoadError = ({ error, retry }: { error: Error; retry: () => void }) => (
  <Notice title="This did not load" action={<Button kind="outline" onClick={retry}>Try again</Button>}>{error.message}</Notice>
);

export function useTitle(title: string) {
  useEffect(() => {
    document.title = title ? `${title} | ${SITE.name}` : `${SITE.name}: rent it for the days you need it`;
  }, [title]);
}
export function PageTitle({ title, children }: { title: string; children?: ReactNode }) {
  useTitle(title);
  return (
    <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
      <h1 className="text-3xl sm:text-4xl">{title}</h1>
      {children}
    </div>
  );
}

/** An amount that counts to its new value, so a changed price is easy to notice. */
export function Money({ value, className }: { value: number; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const shown = useRef(value);
  const still = useReducedMotion();
  useEffect(() => {
    if (still) {
      shown.current = value;
      if (ref.current) ref.current.textContent = rupees(value);
      return;
    }
    const run = animate(shown.current, value, {
      duration: 0.45,
      onUpdate(now) {
        shown.current = now;
        if (ref.current) ref.current.textContent = rupees(now);
      },
    });
    return () => run.stop();
  }, [value, still]);
  return <span className={`tabular-nums ${className ?? ''}`}><span ref={ref} aria-hidden>{rupees(shown.current)}</span><span className="sr-only">{rupees(value)}</span></span>;
}

export const Row = ({ label, children, strong }: { label: ReactNode; children: ReactNode; strong?: boolean }) => (
  <div className={`flex justify-between gap-4 ${strong ? 'text-xl font-bold' : ''}`}><dt className={strong ? '' : 'text-muted'}>{label}</dt><dd className="text-right font-semibold tabular-nums">{children}</dd></div>
);
