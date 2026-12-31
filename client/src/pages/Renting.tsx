import { useQuery } from '@tanstack/react-query';
import { X } from 'lucide-react';
import { motion } from 'motion/react';
import { useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import { BookingRow, RowsSkeleton } from '../components/BookingRow.tsx';
import { CardGrid, GridSkeleton } from '../components/ListingCard.tsx';
import { Photo } from '../components/Photo.tsx';
import { buttonClass, IconButton, LoadError, Notice, PageTitle, Rating } from '../components/ui.tsx';
import { api } from '../lib/api.ts';
import { CONDITION, plural, rupees } from '../lib/format.ts';
import { compare, useCompare } from '../lib/store.ts';
import type { Booking, Card, Listing } from '../lib/types.ts';

const browse = <Link to="/browse" className={buttonClass()}>Browse items</Link>;

export function Favorites() {
  const { data, error, refetch } = useQuery({ queryKey: ['favorites'], queryFn: async () => (await api.get<{ listings: Card[] }>('/favorites')).listings });
  return (
    <div className="wrap pt-8 sm:pt-12">
      <PageTitle title="Saved items" />
      {error && !data ? <LoadError error={error} retry={refetch} /> : !data ? <GridSkeleton count={4} />
        : data.length ? <CardGrid cards={data} /> : <Notice title="Nothing saved yet" action={browse}>Tap the heart on an item to find it here later.</Notice>}
    </div>
  );
}

export function Compare() {
  const ids = useCompare();
  const { data, error, refetch } = useQuery({
    queryKey: ['listings', 'compare', ids],
    queryFn: async () => (await api.get<{ listings: Listing[] }>(`/listings/batch?ids=${ids.join(',')}`)).listings,
    enabled: ids.length > 0,
    placeholderData: (old) => old,
  });
  const items = ids.map((id) => data?.find((item) => item.id === id)).filter((item): item is Listing => Boolean(item));
  const best = (values: number[], low = true) => (values.length > 1 && new Set(values).size > 1 ? (low ? Math.min(...values) : Math.max(...values)) : undefined);
  const rows: [string, (item: Listing) => ReactNode, ((item: Listing) => boolean)?][] = [
    ['Rent a day', (i) => rupees(i.price_per_day), (i) => i.price_per_day === best(items.map((x) => x.price_per_day))],
    ['Rent for a week', (i) => rupees(i.price_per_day * 7 * 0.9)],
    ['Deposit', (i) => rupees(i.deposit), (i) => i.deposit === best(items.map((x) => x.deposit))],
    ['Price to buy', (i) => rupees(i.retail_price)],
    ['Rating', (i) => <Rating value={i.rating} count={i.reviews} />, (i) => i.rating === best(items.map((x) => x.rating), false)],
    ['Condition', (i) => CONDITION[i.condition]],
    ['Shortest rental', (i) => plural(i.min_days, 'day')],
    ['Booking', (i) => (i.instant_book ? 'Instant' : 'Owner says yes first')],
    ['Pickup', (i) => `${i.area}, ${i.city}`],
    ['In the box', (i) => i.included.join(', ')],
  ];
  return (
    <div className="wrap pt-8 sm:pt-12">
      <PageTitle title="Compare items" />
      {!ids.length ? <Notice title="Nothing to compare yet" action={browse}>Tap the two arrows on up to 3 items to see them side by side.</Notice>
        : error && !data ? <LoadError error={error} retry={refetch} />
        : !data ? <div className="skeleton h-96 rounded-3xl" /> : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[36rem] table-fixed text-left">
              <thead>
                <tr>
                  <th scope="col" className="w-32 sm:w-44"><span className="sr-only">Detail</span></th>
                  {items.map((item) => (
                    <th key={item.id} scope="col" className="p-2 align-top font-normal sm:p-3">
                      <div className="relative">
                        <Photo src={item.photos[0]} category={item.category} alt="" className="aspect-square rounded-3xl" />
                        <IconButton label={`Remove ${item.title}`} onClick={() => compare.toggle(item.id)} className="absolute! top-2 right-2 bg-surface/90"><X className="size-5" /></IconButton>
                      </div>
                      <Link to={`/items/${item.id}`} className="mt-3 block text-lg leading-snug font-semibold hover:text-brand">{item.title}</Link>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map(([label, show, wins]) => (
                  <tr key={label} className="border-t border-line">
                    <th scope="row" className="py-4 pr-3 align-top font-medium text-muted">{label}</th>
                    {items.map((item) => <td key={item.id} className="p-3 align-top"><span className={wins?.(item) ? 'rounded-lg bg-good-soft px-2 py-1 font-bold text-good' : 'font-medium'}>{show(item)}</span></td>)}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
    </div>
  );
}

const GROUPS = { open: ['requested', 'accepted', 'active', 'disputed'], past: ['completed', 'rejected', 'cancelled'] };

export function Bookings() {
  const [group, setGroup] = useState<keyof typeof GROUPS>('open');
  const { data, error, refetch } = useQuery({ queryKey: ['bookings', 'renter'], queryFn: async () => (await api.get<{ bookings: Booking[] }>('/bookings?as=renter')).bookings });
  const shown = data?.filter((b) => GROUPS[group].includes(b.status));
  return (
    <div className="wrap max-w-4xl! pt-8 sm:pt-12">
      <PageTitle title="My bookings">
        <div role="group" aria-label="Show" className="flex rounded-2xl bg-sunk p-1">
          {(['open', 'past'] as const).map((g) => (
            <button key={g} type="button" aria-pressed={group === g} onClick={() => setGroup(g)} className="relative min-h-11 rounded-xl px-5 font-semibold">
              {group === g && <motion.span layoutId="group" className="absolute inset-0 rounded-xl bg-surface shadow" />}<span className="relative">{g === 'open' ? 'Open' : 'Past'}</span>
            </button>
          ))}
        </div>
      </PageTitle>
      {error && !data ? <LoadError error={error} retry={refetch} /> : !shown ? <RowsSkeleton />
        : shown.length === 0 ? <Notice title={group === 'open' ? 'No open bookings' : 'No past bookings'} action={browse}>{group === 'open' ? 'When you rent something, you can follow every step here.' : 'Returned and cancelled bookings move here.'}</Notice>
        : <ul key={group}>{shown.map((b, i) => <BookingRow key={b.id} index={i} booking={b} who={`from ${b.owner_name}`}>{b.status === 'completed' && !b.reviewed && <Link to={`/bookings/${b.id}`} className={buttonClass('outline', 'w-full')}>Write a review</Link>}</BookingRow>)}</ul>}
    </div>
  );
}
