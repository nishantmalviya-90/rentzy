import { useId } from 'react';

/** The Exchange Z: one arrow goes out, one comes back. */
export const Z_PATH = 'M17 23H46M37 13L47 23L18 43M18 43H47M18 43L27 52';

export function Mark({ className = 'size-9' }: { className?: string }) {
  const id = useId();
  return (
    <svg viewBox="0 0 64 64" aria-hidden className={className}>
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="1" y2="1"><stop stopColor="#6a35e0" /><stop offset="1" stopColor="#c22f78" /></linearGradient>
      </defs>
      <rect width="64" height="64" rx="18" fill={`url(#${id})`} />
      <path d={Z_PATH} fill="none" stroke="#fff" strokeWidth="6.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export const Logo = () => (
  <span className="inline-flex items-center gap-2.5 font-display text-2xl font-bold tracking-[-0.03em]"><Mark />Rentzy</span>
);
