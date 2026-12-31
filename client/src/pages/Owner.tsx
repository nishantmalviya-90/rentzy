import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { motion } from 'motion/react';
import { useState } from 'react';
import { Link, Outlet } from 'react-router';
import { Bars, Figures, Ranking } from '../components/Bars.tsx';
import { BookingRow, RowsSkeleton } from '../components/BookingRow.tsx';
import { Photo } from '../components/Photo.tsx';
import { Tabs } from '../components/Tabs.tsx';
import { Button, buttonClass, Chip, LoadError, Modal, Notice, PageTitle, Rating } from '../components/ui.tsx';
import { api } from '../lib/api.ts';
import { firstName, plural, rupees } from '../lib/format.ts';
import { useToast } from '../lib/toast.tsx';
import type { Booking, Card, Listing } from '../lib/types.ts';
import { useBookingAction } from './BookingDetail.tsx';

interface Summary {
  earned: number;
  upcoming_rent: number;
  waiting: number;
  out_now: number;
  completed: number;
  months: { month: string; earned: number }[];
  top: { id: number; title: string; rentals: number; earned: number }[];
}
const useSummary = () => useQuery({ queryKey: ['bookings', 'summary'], queryFn: () => api.get<Summary>('/owner/summary') });
const useOwnerBookings = () => useQuery({ queryKey: ['bookings', 'owner'], queryFn: async () => (await api.get<{ bookings: Booking[] }>('/bookings?as=owner')).bookings });

export function OwnerLayout() {
  const { data } = useSummary();
  return (
    <div className="wrap pt-8 sm:pt-12">
      <PageTitle title="Owner dashboard"><Link to="/owner/items/new" className={buttonClass()}><Plus aria-hidden className="size-5" />List an item</Link></PageTitle>
      <Tabs label="Owner pages" tabs={[['/owner', 'Overview'], ['/owner/bookings', 'Bookings', data?.waiting], ['/owner/items', 'My items']]} />
      <Outlet />
    </div>
  );
}

function RequestRow({ booking, index }: { booking: Booking; index: number }) {
  const act = useBookingAction(booking.id);
  return (
    <BookingRow booking={booking} who={`for ${firstName(booking.renter_name)}, ${rupees(booking.rent)} rent`} index={index}>
      {booking.status === 'requested' && (
        <>
          <Button kind="outline" className="flex-1" disabled={act.isPending} onClick={() => act.mutate({ action: 'reject' })}>Decline</Button>
          <Button className="flex-1" busy={act.isPending} onClick={() => act.mutate({ action: 'accept' })}>Accept</Button>
        </>
      )}
    </BookingRow>
  );
}

export function OwnerOverview() {
  const { data, error, refetch } = useSummary();
  const { data: bookings } = useOwnerBookings();
  const waiting = bookings?.filter((b) => b.status === 'requested') ?? [];
  if (error && !data) return <LoadError error={error} retry={refetch} />;
  if (!data) return <RowsSkeleton />;
  return (
    <div className="space-y-14">
      <Figures items={[['Earned so far', rupees(data.earned)], ['Rent on the way', rupees(data.upcoming_rent)], ['Out with renters', String(data.out_now)], ['Finished rentals', String(data.completed)]]} />
      {waiting.length > 0 && <section><h2 className="text-2xl">Waiting for your answer</h2><ul className="mt-2">{waiting.map((b, i) => <RequestRow key={b.id} booking={b} index={i} />)}</ul></section>}
      <div className="grid gap-14 lg:grid-cols-2">
        <Bars title="Earnings in the last 6 months" data={data.months.map((m) => ({ label: m.month, value: m.earned }))} format={(v) => (v ? rupees(v) : '0')} />
        <Ranking title="Your best earners" data={data.top.map((t) => ({ label: `${t.title}, ${plural(t.rentals, 'rental')}`, value: t.earned }))} format={rupees} />
      </div>
    </div>
  );
}

export function OwnerBookings() {
  const { data, error, refetch } = useOwnerBookings();
  if (error && !data) return <LoadError error={error} retry={refetch} />;
  if (!data) return <RowsSkeleton />;
  if (!data.length) return <Notice title="No bookings yet">Good photos and a fair deposit bring the first one.</Notice>;
  const order = ['requested', 'disputed', 'active', 'accepted'];
  const rank = (b: Booking) => (order.indexOf(b.status) + 1 || 9);
  return <ul>{[...data].sort((a, b) => rank(a) - rank(b)).map((b, i) => <RequestRow key={b.id} booking={b} index={i} />)}</ul>;
}

export const ITEM_STATUS: Record<Card['status'], [text: string, tone: string]> = {
  review: ['In review', 'bg-warn-soft text-warn'],
  live: ['Live', 'bg-good-soft text-good'],
  paused: ['Paused', 'bg-sunk text-muted'],
  rejected: ['Not approved', 'bg-bad-soft text-bad'],
  archived: ['Removed', 'bg-sunk text-muted'],
};

export function OwnerItems() {
  const queryClient = useQueryClient();
  const showToast = useToast();
  const [removing, setRemoving] = useState<Listing | null>(null);
  const { data, error, refetch } = useQuery({ queryKey: ['listings', 'mine'], queryFn: async () => (await api.get<{ listings: Listing[] }>('/listings/mine')).listings });
  const change = useMutation({
    mutationFn: ({ id, status }: { id: number; status: string }) => api.post(`/listings/${id}/status`, { status }),
    onSuccess: (_data, { status }) => { setRemoving(null); showToast({ live: 'Item is live again', paused: 'Item paused', archived: 'Item removed' }[status]!); },
    onError: (err) => { setRemoving(null); showToast(err.message, { tone: 'error' }); },
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['listings'] }),
  });
  if (error && !data) return <LoadError error={error} retry={refetch} />;
  if (!data) return <RowsSkeleton />;
  if (!data.length) return <Notice title="You have not listed anything yet" action={<Link to="/owner/items/new" className={buttonClass()}>List an item</Link>}>Start with something you use twice a year. A tent, a camera or a suit all work.</Notice>;
  return (
    <>
      <ul>
        {data.map((item, i) => (
          <motion.li key={item.id} layout initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(i, 8) * 0.04 }} className="flex flex-wrap items-center gap-4 border-b border-line py-5 sm:flex-nowrap">
            <Photo src={item.photos[0]} category={item.category} alt="" className="size-20 shrink-0 rounded-2xl sm:size-24" />
            <div className="min-w-0 flex-1">
              <Link to={`/items/${item.id}`} className="text-lg leading-snug font-semibold hover:text-brand">{item.title}</Link>
              <p className="flex flex-wrap items-center gap-x-4 text-muted"><span>{rupees(item.price_per_day)} a day</span><Rating value={item.rating} count={item.reviews} /><span>{plural(item.times_rented, 'rental')}</span></p>
              <div className="mt-1.5"><Chip tone={ITEM_STATUS[item.status][1]}>{ITEM_STATUS[item.status][0]}</Chip></div>
            </div>
            {item.showcase ? <p className="w-full text-muted sm:w-44">Showcase item. It stays as it is.</p> : (
              <div className="flex w-full gap-2 sm:w-auto">
                <Link to={`/owner/items/${item.id}`} className={buttonClass('outline', 'flex-1')}>Edit</Link>
                {(item.status === 'live' || item.status === 'paused') && <Button kind="outline" className="flex-1" disabled={change.isPending} onClick={() => change.mutate({ id: item.id, status: item.status === 'live' ? 'paused' : 'live' })}>{item.status === 'live' ? 'Pause' : 'Go live'}</Button>}
                <Button kind="ghost" onClick={() => setRemoving(item)}>Remove</Button>
              </div>
            )}
          </motion.li>
        ))}
      </ul>
      <Modal open={Boolean(removing)} onClose={() => setRemoving(null)} title="Remove this item?">
        <p>Renters will no longer find {removing?.title}. Finished bookings stay in your history.</p>
        <div className="mt-6 flex gap-3"><Button kind="outline" className="flex-1" onClick={() => setRemoving(null)}>Keep it</Button><Button kind="danger" className="flex-1" busy={change.isPending} onClick={() => change.mutate({ id: removing!.id, status: 'archived' })}>Remove</Button></div>
      </Modal>
    </>
  );
}
