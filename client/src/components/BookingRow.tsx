import { motion } from 'motion/react';
import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { rangeText } from '../lib/format.ts';
import type { Booking } from '../lib/types.ts';
import { Photo } from './Photo.tsx';
import { StatusChip } from './ui.tsx';

export function BookingRow({ booking, who, children, index = 0 }: { booking: Booking; who: string; children?: ReactNode; index?: number }) {
  return (
    <motion.li layout initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(index, 8) * 0.04 }} className="relative flex flex-wrap items-center gap-4 border-b border-line py-5 sm:flex-nowrap">
      <Photo src={booking.photos[0]} category={booking.category} alt="" className="size-20 shrink-0 rounded-2xl sm:size-24" />
      <div className="min-w-0 flex-1">
        <Link to={`/bookings/${booking.id}`} viewTransition className="text-lg leading-snug font-semibold after:absolute after:inset-0 hover:text-brand">{booking.title}</Link>
        <p className="text-muted">{rangeText(booking.start_date, booking.end_date)}, {who}</p>
        <div className="mt-1.5"><StatusChip value={booking.status} /></div>
      </div>
      {children && <div className="relative flex w-full gap-2 sm:w-auto">{children}</div>}
    </motion.li>
  );
}
export const RowsSkeleton = () => <div role="status" aria-label="Loading" className="space-y-4">{[0, 1, 2, 3].map((i) => <div key={i} className="skeleton h-24 rounded-2xl" />)}</div>;
