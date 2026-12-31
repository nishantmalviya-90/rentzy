import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { motion } from 'motion/react';
import { useState, type FormEvent, type ReactNode } from 'react';
import { Link, Outlet } from 'react-router';
import { Bars, Figures, Ranking } from '../components/Bars.tsx';
import { RowsSkeleton } from '../components/BookingRow.tsx';
import { Photo } from '../components/Photo.tsx';
import { Tabs } from '../components/Tabs.tsx';
import { Button, Chip, Field, inputClass, LoadError, PageTitle, StatusChip } from '../components/ui.tsx';
import { api } from '../lib/api.ts';
import { CATEGORY, plural, rangeText, rupees } from '../lib/format.ts';
import { useToast } from '../lib/toast.tsx';
import type { Booking, Card, Category } from '../lib/types.ts';
import { ITEM_STATUS } from './Owner.tsx';

interface Overview {
  rent: number;
  completed_rent: number;
  bookings: number;
  out_now: number;
  disputes: number;
  stopped: number;
  users: number;
  live: number;
  review: number;
  months: { month: string; rent: number; bookings: number }[];
  categories: { category: Category; rent: number; bookings: number }[];
}
const useOverview = () => useQuery({ queryKey: ['admin', 'overview'], queryFn: () => api.get<Overview>('/admin/overview') });

/** Sends an admin change, says what happened and refreshes the admin pages. */
function useAdminAction<T>(run: (input: T) => Promise<unknown>, done: (input: T) => string, after?: () => void) {
  const queryClient = useQueryClient();
  const showToast = useToast();
  return useMutation({
    mutationFn: run,
    onSuccess: (_data, input) => { showToast(done(input)); after?.(); },
    onError: (err) => showToast(err.message, { tone: 'error' }),
    onSettled: () => { queryClient.invalidateQueries({ queryKey: ['admin'] }); queryClient.invalidateQueries({ queryKey: ['listings'] }); },
  });
}

export function AdminLayout() {
  const { data } = useOverview();
  return (
    <div className="wrap pt-8 sm:pt-12">
      <PageTitle title="Admin" />
      <Tabs label="Admin pages" tabs={[['/admin', 'Overview'], ['/admin/items', 'Items', data?.review], ['/admin/bookings', 'Bookings', data?.disputes], ['/admin/users', 'People'], ['/admin/coupons', 'Coupons']]} />
      <Outlet />
    </div>
  );
}

export function AdminOverview() {
  const { data, error, refetch } = useOverview();
  if (error && !data) return <LoadError error={error} retry={refetch} />;
  if (!data) return <RowsSkeleton />;
  return (
    <div className="space-y-14">
      <Figures items={[['Rent booked', rupees(data.rent)], ['Platform fee, 10% of finished rent', rupees(data.completed_rent * 0.1)], ['Bookings', String(data.bookings)], ['Out with renters', String(data.out_now)], ['Live items', String(data.live)], ['People', String(data.users)], ['Damage reports open', String(data.disputes)], ['Cancelled or declined', String(data.stopped)]]} />
      <div className="grid gap-14 lg:grid-cols-2">
        <Bars title="Rent booked in the last 6 months" data={data.months.map((m) => ({ label: m.month, value: m.rent }))} format={(v) => (v ? rupees(v) : '0')} />
        <Ranking title="Rent by category" data={data.categories.map((c) => ({ label: `${CATEGORY[c.category].name}, ${plural(c.bookings, 'booking')}`, value: c.rent }))} format={rupees} />
      </div>
    </div>
  );
}

function Rows<T>({ path, pick, children }: { path: string; pick: (data: any) => T[]; children: (row: T) => ReactNode }) {
  const { data, error, refetch } = useQuery({ queryKey: ['admin', path], queryFn: async () => pick(await api.get(`/admin/${path}`)) });
  if (error && !data) return <LoadError error={error} retry={refetch} />;
  if (!data) return <RowsSkeleton />;
  if (!data.length) return <p className="py-10 text-center text-muted">Nothing here yet.</p>;
  return <ul>{data.map(children)}</ul>;
}
const line = 'relative flex flex-wrap items-center gap-x-5 gap-y-3 border-b border-line py-4';

export function AdminItems() {
  const review = useAdminAction(({ id, approve }: { id: number; approve: boolean }) => api.post(`/admin/listings/${id}/review`, { approve }), ({ approve }) => (approve ? 'Approved, the item is live' : 'Sent back to the owner'));
  return (
    <Rows<Card & { description: string }> path="listings" pick={(d) => d.listings}>
      {(item) => (
        <motion.li key={item.id} layout className={line}>
          <Photo src={item.photos[0]} category={item.category} alt="" className="size-20 shrink-0 rounded-2xl" />
          <div className="min-w-48 flex-1">
            <p className="text-lg font-semibold">{item.title}</p>
            <p className="text-muted">{item.owner_name}, {item.city}, {rupees(item.price_per_day)} a day</p>
            {item.status === 'review' && <p className="mt-1 max-w-2xl">{item.description}</p>}
          </div>
          {item.status === 'review' ? (
            <div className="flex gap-2"><Button kind="outline" disabled={review.isPending} onClick={() => review.mutate({ id: item.id, approve: false })}>Send back</Button><Button disabled={review.isPending} onClick={() => review.mutate({ id: item.id, approve: true })}>Approve</Button></div>
          ) : <Chip tone={ITEM_STATUS[item.status][1]}>{ITEM_STATUS[item.status][0]}</Chip>}
        </motion.li>
      )}
    </Rows>
  );
}

export function AdminBookings() {
  return (
    <Rows<Booking> path="bookings" pick={(d) => d.bookings}>
      {(b) => (
        <li key={b.id} className={line}>
          <div className="min-w-48 flex-1">
            <Link to={`/bookings/${b.id}`} className="text-lg font-semibold after:absolute after:inset-0 hover:text-brand">{b.title}</Link>
            <p className="text-muted">{b.renter_name} from {b.owner_name}, {rangeText(b.start_date, b.end_date)}</p>
            {b.status === 'disputed' && <p className="mt-1">{rupees(b.damage_amount)} asked: {b.damage_note}</p>}
          </div>
          <b className="tabular-nums">{rupees(b.rent)}</b><StatusChip value={b.status} />
        </li>
      )}
    </Rows>
  );
}

interface Person {
  id: number;
  name: string;
  email: string;
  city: string;
  suspended: boolean;
  listings: number;
  orders: number;
}
export function AdminUsers() {
  const suspend = useAdminAction(({ id, suspended }: Person) => api.post(`/admin/users/${id}/suspend`, { suspended: !suspended }), ({ name, suspended }) => (suspended ? `${name} can log in again` : `${name} is suspended and logged out`));
  return (
    <Rows<Person> path="users" pick={(d) => d.users}>
      {(p) => (
        <li key={p.id} className={line}>
          <div className="min-w-48 flex-1"><p className="text-lg font-semibold">{p.name} {p.suspended && <Chip tone="bg-bad-soft text-bad">Suspended</Chip>}</p><p className="break-all text-muted">{p.email}</p></div>
          <p className="text-muted">{plural(p.listings, 'item')}, {plural(p.orders, 'order')}</p>
          <Button kind="outline" disabled={suspend.isPending} onClick={() => suspend.mutate(p)}>{p.suspended ? 'Allow again' : 'Suspend'}</Button>
        </li>
      )}
    </Rows>
  );
}

interface Coupon {
  code: string;
  percent: number;
  max_discount: number;
  min_rent: number;
  active: boolean;
  used: number;
}
export function AdminCoupons() {
  const empty = { code: '', percent: '', max_discount: '', min_rent: '0' };
  const [form, setForm] = useState(empty);
  const toggle = useAdminAction(({ code, active }: Coupon) => api.post(`/admin/coupons/${code}/active`, { active: !active }), ({ code, active }) => `${code} is ${active ? 'off' : 'on'}`);
  const create = useAdminAction((_: void) => api.post('/admin/coupons', { code: form.code, percent: Number(form.percent), max_discount: Number(form.max_discount), min_rent: Number(form.min_rent) }), () => 'Coupon created', () => setForm(empty));
  const number = (key: keyof typeof form, min: number, max: number) => (
    <input id={key} type="number" inputMode="numeric" required min={min} max={max} value={form[key]} onChange={(e) => setForm({ ...form, [key]: e.target.value })} className={inputClass} />
  );
  return (
    <div className="grid gap-12 lg:grid-cols-[1.4fr_1fr]">
      <Rows<Coupon> path="coupons" pick={(d) => d.coupons}>
        {(c) => (
          <li key={c.code} className={line}>
            <div className="min-w-48 flex-1"><p className="font-display text-xl font-bold">{c.code}</p><p className="text-muted">{c.percent}% off, up to {rupees(c.max_discount)}{c.min_rent > 0 && `, from ${rupees(c.min_rent)} rent`}. Used {plural(c.used, 'time')}.</p></div>
            <button type="button" role="switch" aria-checked={c.active} aria-label={`${c.code} active`} disabled={toggle.isPending} onClick={() => toggle.mutate(c)} className={`flex h-9 w-16 items-center rounded-full p-1 transition-colors ${c.active ? 'justify-end bg-[#6a35e0]' : 'justify-start bg-muted'}`}><motion.span layout transition={{ type: 'spring', stiffness: 600, damping: 32 }} className="size-7 rounded-full bg-white" /></button>
          </li>
        )}
      </Rows>
      <form onSubmit={(e: FormEvent) => { e.preventDefault(); create.mutate(); }} className="grid content-start gap-4 self-start rounded-3xl bg-sunk p-6">
        <h2 className="text-2xl">New coupon</h2>
        <Field id="code" label="Code"><input id="code" required pattern="[A-Z0-9]{4,16}" title="4 to 16 letters and numbers" value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })} className={inputClass} /></Field>
        <div className="grid grid-cols-2 gap-4"><Field id="percent" label="Percent off">{number('percent', 1, 90)}</Field><Field id="max_discount" label="At most (₹)">{number('max_discount', 1, 100000)}</Field></div>
        <Field id="min_rent" label="Smallest rent (₹)">{number('min_rent', 0, 1000000)}</Field>
        <Button type="submit" busy={create.isPending}>Create coupon</Button>
      </form>
    </div>
  );
}
