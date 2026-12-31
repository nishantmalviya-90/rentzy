import { motion } from 'motion/react';

/** A simple bar chart. Every bar carries its own value, so nobody has to read it off an axis. */
export function Bars({ title, data, format }: { title: string; data: { label: string; value: number }[]; format: (value: number) => string }) {
  const top = Math.max(...data.map((d) => d.value), 1);
  return (
    <figure>
      <figcaption className="font-display text-xl font-bold">{title}</figcaption>
      <ul className="mt-5 flex h-60 items-end gap-2 sm:gap-4">
        {data.map((d, i) => (
          <li key={d.label} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1.5">
            <span className="text-[0.9rem] font-semibold tabular-nums sm:text-base">{format(d.value)}</span>
            <motion.span aria-hidden initial={{ height: 0 }} animate={{ height: `${Math.max((d.value / top) * 76, 1.5)}%` }} transition={{ delay: i * 0.06, duration: 0.7, ease: [0.22, 1, 0.36, 1] }} className={`w-full max-w-20 rounded-t-xl ${d.value ? 'bg-[#6a35e0] dark:bg-[#a583ff]' : 'bg-line'}`} />
            <span className="text-muted">{d.label}</span>
          </li>
        ))}
      </ul>
    </figure>
  );
}

/** The same idea lying down, for names that need room. */
export function Ranking({ title, data, format }: { title: string; data: { label: string; value: number }[]; format: (value: number) => string }) {
  const top = Math.max(...data.map((d) => d.value), 1);
  return (
    <figure>
      <figcaption className="font-display text-xl font-bold">{title}</figcaption>
      {data.length === 0 && <p className="mt-3 text-muted">Nothing to show yet.</p>}
      <ul className="mt-5 space-y-4">
        {data.map((d, i) => (
          <li key={d.label}>
            <p className="flex justify-between gap-4"><span className="truncate">{d.label}</span><b className="tabular-nums">{format(d.value)}</b></p>
            <motion.span aria-hidden initial={{ width: 0 }} animate={{ width: `${Math.max((d.value / top) * 100, 1.5)}%` }} transition={{ delay: i * 0.06, duration: 0.7, ease: [0.22, 1, 0.36, 1] }} className="mt-1.5 block h-3 rounded-full bg-[#6a35e0] dark:bg-[#a583ff]" />
          </li>
        ))}
      </ul>
    </figure>
  );
}

export const Figures = ({ items }: { items: [label: string, value: string][] }) => (
  <dl className="grid grid-cols-2 gap-x-6 gap-y-6 border-y border-line py-6 lg:grid-cols-4">
    {items.map(([label, value]) => <div key={label} className="flex flex-col-reverse"><dt className="text-muted">{label}</dt><dd className="font-display text-3xl font-bold tracking-[-0.03em] sm:text-4xl">{value}</dd></div>)}
  </dl>
);
