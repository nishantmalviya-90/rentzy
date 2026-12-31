import type { BookingStatus, Category, Condition } from './types.ts';

export const rupees = (amount: number) => `₹${Math.round(amount).toLocaleString('en-IN')}`;
export const plural = (n: number, word: string) => `${n.toLocaleString('en-IN')} ${word}${n === 1 ? '' : 's'}`;
export const firstName = (name: string) => name.split(' ')[0]!;

export const CATEGORY: Record<Category, { name: string; one: string }> = {
  cameras: { name: 'Cameras', one: 'a camera' },
  bikes: { name: 'Bikes', one: 'a bike' },
  camping: { name: 'Camping gear', one: 'camping gear' },
  outfits: { name: 'Outfits', one: 'an outfit' },
  party: { name: 'Party gear', one: 'party gear' },
  gaming: { name: 'Games', one: 'a game' },
  music: { name: 'Instruments', one: 'an instrument' },
  tools: { name: 'Tools', one: 'a tool' },
};
export const CATEGORIES = Object.keys(CATEGORY) as Category[];
export const CONDITION: Record<Condition, string> = { new: 'Like new', excellent: 'Excellent', good: 'Good, with signs of use' };

export const STATUS: Record<BookingStatus, string> = {
  requested: 'Waiting for the owner',
  accepted: 'Accepted',
  active: 'With the renter',
  disputed: 'Damage reported',
  completed: 'Returned',
  rejected: 'Not accepted',
  cancelled: 'Cancelled',
};

// ---- Dates. The app passes days around as 'YYYY-MM-DD' text, so time zones cannot move them. ----
export const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
const utc = (day: string) => new Date(`${day}T00:00:00Z`);
export const addDays = (day: string, n: number) => new Date(utc(day).getTime() + n * 86_400_000).toISOString().slice(0, 10);
/** Both ends count: Friday to Sunday is 3 days. */
export const countDays = (start: string, end: string) => Math.round((utc(end).getTime() - utc(start).getTime()) / 86_400_000) + 1;
export const dayText = (day: string, long = false) =>
  utc(day).toLocaleDateString('en-IN', { timeZone: 'UTC', day: 'numeric', month: long ? 'long' : 'short', ...(long && { weekday: 'long' }) });
export const rangeText = (start: string, end: string) => (start === end ? dayText(start) : `${dayText(start)} to ${dayText(end)}`);

/** The next Saturday and Sunday. On a Sunday it is the one after. */
export function nextWeekend(from = today()) {
  const start = addDays(from, 6 - utc(from).getUTCDay());
  return { start, end: addDays(start, 1) };
}

export function timeAgo(iso: string) {
  const minutes = Math.round((Date.now() - new Date(iso).getTime()) / 60_000);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes} min ago`;
  if (minutes < 24 * 60) return `${Math.round(minutes / 60)} h ago`;
  const days = Math.round(minutes / 1440);
  if (days < 30) return days === 1 ? 'yesterday' : `${days} days ago`;
  return new Date(iso).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
}
