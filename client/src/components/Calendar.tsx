import { ChevronLeft, ChevronRight } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useState } from 'react';
import { addDays, countDays, dayText, today } from '../lib/format.ts';
import type { Range } from '../lib/types.ts';
import { IconButton } from './ui.tsx';

export type PartRange = { start?: string; end?: string };
const FURTHEST_DAYS = 180;
const monthOf = (day: string) => day.slice(0, 7);
const addMonths = (month: string, n: number) => {
  const [y, m] = month.split('-').map(Number) as [number, number];
  return new Date(Date.UTC(y, m - 1 + n, 1)).toISOString().slice(0, 7);
};

/** Pick a first and a last day. Booked days are crossed out, and a range can never jump over them. */
export function Calendar({ value, onChange, booked = [], minDays = 1, maxDays = 90 }: {
  value: PartRange; onChange: (value: PartRange) => void; booked?: Range[]; minDays?: number; maxDays?: number;
}) {
  const now = today();
  const last = addDays(now, FURTHEST_DAYS);
  const [month, setMonth] = useState(monthOf(value.start ?? now));
  const [direction, setDirection] = useState(1);
  const [hover, setHover] = useState<string>();
  const { start, end } = value;
  const choosingEnd = Boolean(start && !end);

  const isBooked = (day: string) => booked.some((b) => b.start <= day && day <= b.end);
  const nextBooked = start && booked.map((b) => b.start).filter((day) => day > start).sort()[0];
  const canEnd = (day: string) =>
    start !== undefined && day >= start && (!nextBooked || day < nextBooked) && countDays(start, day) >= minDays && countDays(start, day) <= maxDays;

  function pick(day: string) {
    if (choosingEnd && canEnd(day)) onChange({ start, end: day });
    else onChange({ start: day });
  }
  const shownEnd = end ?? (choosingEnd && hover && canEnd(hover) ? hover : undefined);

  const first = new Date(`${month}-01T00:00:00Z`);
  const blanks = (first.getUTCDay() + 6) % 7; // the week starts on Monday
  const length = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
  const days = Array.from({ length }, (_, i) => `${month}-${String(i + 1).padStart(2, '0')}`);
  const move = (n: number) => { setDirection(n); setMonth(addMonths(month, n)); };

  return (
    <div className="select-none">
      <div className="flex items-center justify-between">
        <IconButton label="Previous month" disabled={month <= monthOf(now)} onClick={() => move(-1)} className="disabled:opacity-30"><ChevronLeft className="size-5" /></IconButton>
        <p aria-live="polite" className="font-display font-bold">{first.toLocaleDateString('en-IN', { month: 'long', year: 'numeric', timeZone: 'UTC' })}</p>
        <IconButton label="Next month" disabled={month >= monthOf(last)} onClick={() => move(1)} className="disabled:opacity-30"><ChevronRight className="size-5" /></IconButton>
      </div>
      <div aria-hidden className="mt-1 grid grid-cols-7 text-center text-muted">{['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'].map((d) => <span key={d}>{d}</span>)}</div>
      <div className="overflow-hidden">
        <AnimatePresence mode="popLayout" initial={false} custom={direction}>
          <motion.div key={month} initial={{ x: direction * 60, opacity: 0 }} animate={{ x: 0, opacity: 1 }} exit={{ x: direction * -60, opacity: 0 }} transition={{ duration: 0.22, ease: 'easeOut' }} className="grid grid-cols-7 gap-y-1 py-1" onMouseLeave={() => setHover(undefined)}>
            {Array.from({ length: blanks }, (_, i) => <span key={i} />)}
            {days.map((day) => {
              const off = day < now || day > last || isBooked(day);
              const edge = day === start || day === shownEnd;
              const inside = Boolean(start && shownEnd && day >= start && day <= shownEnd);
              return (
                <button
                  key={day}
                  type="button"
                  disabled={off}
                  onClick={() => pick(day)}
                  onMouseEnter={() => setHover(day)}
                  onFocus={() => setHover(day)}
                  aria-pressed={inside || edge}
                  aria-label={`${dayText(day, true)}${isBooked(day) ? ', booked' : ''}`}
                  className={`relative h-11 transition-colors ${inside ? 'bg-brand-soft' : ''} ${day === start ? 'rounded-l-xl' : ''} ${day === shownEnd || (day === start && !shownEnd) ? 'rounded-r-xl' : ''} ${isBooked(day) ? 'text-muted line-through' : off ? 'text-muted/50' : 'font-semibold'} ${!off && !inside ? 'rounded-xl hover:bg-sunk' : ''}`}
                >
                  {edge && <motion.span aria-hidden initial={{ scale: 0.6 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 500, damping: 24 }} className="aurora absolute inset-0 rounded-xl" />}
                  <span className={`relative ${edge ? 'text-white' : ''}`}>{Number(day.slice(8))}</span>
                </button>
              );
            })}
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  );
}
