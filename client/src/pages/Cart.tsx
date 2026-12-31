import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ShieldCheck, Tag, Trash2, Truck } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router';
import { Z_PATH } from '../components/Logo.tsx';
import { Photo } from '../components/Photo.tsx';
import { Button, buttonClass, Field, IconButton, inputClass, LoadError, Modal, Money, Notice, PageTitle, Row } from '../components/ui.tsx';
import { ApiError, api } from '../lib/api.ts';
import { useAuth } from '../lib/auth.tsx';
import { plural, rangeText, rupees } from '../lib/format.ts';
import { cart, useCart } from '../lib/store.ts';
import type { Quote } from '../lib/types.ts';

interface Order {
  orderId: number;
  total: number;
  holdMinutes: number;
}
interface Paid {
  bookings: { id: number; status: string; title: string }[];
}

/** Looks and works like a payment window, but asks for no card or UPI details, because no money moves. */
function PayWindow({ order, onClose, onPaid }: { order: Order | null; onClose: () => void; onPaid: (paid: Paid) => void }) {
  const [method, setMethod] = useState<'UPI' | 'Card'>('UPI');
  const [left, setLeft] = useState(0);
  useEffect(() => {
    if (!order) return;
    const end = Date.now() + order.holdMinutes * 60_000;
    const tick = () => setLeft(Math.max(0, Math.round((end - Date.now()) / 1000)));
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [order]);
  const pay = useMutation({
    mutationFn: async (succeed: boolean) => {
      const signed = await api.post<object>(`/orders/${order!.orderId}/test-charge`, { succeed });
      return api.post<Paid>(`/orders/${order!.orderId}/verify`, signed);
    },
    onSuccess: onPaid,
  });
  return (
    <Modal open={Boolean(order)} onClose={onClose} title="Test payment">
      <p className="text-muted">No money moves and no bank details are needed. Your dates are held for <b className="text-ink tabular-nums">{Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')}</b>.</p>
      <div role="group" aria-label="Payment method" className="mt-5 grid grid-cols-2 gap-1 rounded-2xl bg-sunk p-1">
        {(['UPI', 'Card'] as const).map((m) => (
          <button key={m} type="button" aria-pressed={method === m} onClick={() => setMethod(m)} className="relative min-h-11 rounded-xl font-semibold">
            {method === m && <motion.span layoutId="method" className="absolute inset-0 rounded-xl bg-surface shadow" />}<span className="relative">{m}</span>
          </button>
        ))}
      </div>
      <p className="mt-4 rounded-2xl border border-line px-4 py-3 font-medium">{method === 'UPI' ? 'Test UPI account' : 'Test card ending in 0000'}</p>
      {pay.error && <p role="alert" className="mt-4 rounded-xl bg-bad-soft px-4 py-3 font-medium text-bad">{pay.error.message}</p>}
      <Button className="mt-5 min-h-14 w-full text-lg" busy={pay.isPending} disabled={left === 0} onClick={() => pay.mutate(true)}>Pay {rupees(order?.total ?? 0)} (test)</Button>
      <Button kind="ghost" className="mt-2 w-full" disabled={pay.isPending} onClick={() => pay.mutate(false)}>Try a failed payment</Button>
    </Modal>
  );
}

function Done({ paid, orderId }: { paid: Paid; orderId: number }) {
  const waiting = paid.bookings.filter((b) => b.status === 'requested').length;
  return (
    <div className="mx-auto max-w-lg px-4 py-14 text-center">
      <div className="relative mx-auto size-32">
        {Array.from({ length: 12 }, (_, i) => (
          <motion.span key={i} aria-hidden initial={{ x: 0, y: 0, scale: 0 }} animate={{ x: Math.cos((i / 12) * 6.28) * 110, y: Math.sin((i / 12) * 6.28) * 110, scale: [0, 1, 0] }} transition={{ delay: 0.75, duration: 0.9, ease: 'easeOut' }} className="absolute top-1/2 left-1/2 size-3 rounded-full" style={{ background: ['#6a35e0', '#c22f78', '#ffd0a8'][i % 3] }} />
        ))}
        <motion.svg initial={{ scale: 0.5, rotate: -12 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: 'spring', stiffness: 260, damping: 15 }} viewBox="0 0 64 64" aria-hidden className="draw relative">
          <defs><linearGradient id="done" x1="0" y1="0" x2="1" y2="1"><stop stopColor="#6a35e0" /><stop offset="1" stopColor="#c22f78" /></linearGradient></defs>
          <rect width="64" height="64" rx="18" fill="url(#done)" /><path pathLength="1" d={Z_PATH} fill="none" stroke="#fff" strokeWidth="6.5" strokeLinecap="round" strokeLinejoin="round" />
        </motion.svg>
      </div>
      <h1 className="mt-8 text-4xl">{waiting === paid.bookings.length ? 'Request sent' : 'You are booked'}</h1>
      <p className="mt-3 text-lg text-muted">{waiting ? `${waiting === 1 ? 'One owner has' : `${waiting} owners have`} to say yes. If they cannot, you get the full amount back.` : 'The owner is expecting you. All details are in your bookings.'}</p>
      <ul className="mt-8 space-y-2 text-left">{paid.bookings.map((b) => <li key={b.id}><Link to={`/bookings/${b.id}`} className="flex items-center justify-between gap-3 rounded-2xl bg-sunk px-5 py-4 font-semibold hover:text-brand">{b.title}<span className="text-muted">{b.status === 'requested' ? 'Waiting' : 'Accepted'}</span></Link></li>)}</ul>
      <div className="mt-6 flex flex-wrap justify-center gap-3"><Link to="/bookings" className={buttonClass()}>See my bookings</Link><a href={`/api/orders/${orderId}/invoice.pdf`} className={buttonClass('outline')}>Download invoice</a></div>
    </div>
  );
}

export function Cart() {
  const items = useCart();
  const { user } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [code, setCode] = useState('');
  const [coupon, setCoupon] = useState('');
  const [delivery, setDelivery] = useState(false);
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [order, setOrder] = useState<Order | null>(null);
  const [done, setDone] = useState<{ paid: Paid; orderId: number } | null>(null);

  const body = { items, delivery, ...(coupon && { coupon }) };
  const { data: quote, error, refetch } = useQuery({
    queryKey: ['listings', 'cart', body, user?.id],
    queryFn: () => api.post<Quote>('/orders/quote', body),
    enabled: items.length > 0,
    placeholderData: keepPreviousData,
  });
  const create = useMutation({
    mutationFn: () => api.post<Order>('/orders', { ...body, phone, address }),
    onSuccess: setOrder,
    onError: () => refetch(), // the dates may have gone, so show which item has the problem
  });
  const fieldError = (name: string) => (create.error instanceof ApiError && create.error.field === name ? create.error.message : undefined);

  if (done) return <Done {...done} />;
  if (!items.length) return <Notice title="Your cart is empty" action={<Link to="/browse" className={buttonClass()}>Browse items</Link>}>Pick an item and the days you need it. You can rent from several owners in one payment.</Notice>;
  if (error && !quote) return <LoadError error={error} retry={refetch} />;
  const blocked = quote?.lines.some((line) => line.problem) ?? true;

  function submit(event: FormEvent) {
    event.preventDefault();
    if (user) create.mutate();
    else navigate('/login', { state: { from: '/cart' } });
  }
  return (
    <div className="wrap pt-8 sm:pt-12">
      <PageTitle title="Your cart" />
      <form onSubmit={submit} className="grid items-start gap-10 lg:grid-cols-[1.5fr_1fr] lg:gap-14">
        <div>
          <ul className="divide-y divide-line border-y border-line">
            <AnimatePresence initial={false}>
              {quote ? quote.lines.map((line) => (
                <motion.li key={`${line.listingId}${line.start}${line.end}`} layout exit={{ opacity: 0, height: 0 }} className="overflow-hidden">
                  <div className="flex gap-4 py-5">
                    {line.listing && <Photo src={line.listing.photos[0]} category={line.listing.category} alt="" className="size-24 shrink-0 rounded-2xl sm:size-28" />}
                    <div className="min-w-0 flex-1">
                      {line.listing ? <Link to={`/items/${line.listingId}?start=${line.start}&end=${line.end}`} className="text-lg leading-snug font-semibold hover:text-brand">{line.listing.title}</Link> : <p className="text-lg font-semibold">Item removed</p>}
                      <p className="text-muted">{rangeText(line.start, line.end)}{line.days > 0 && `, ${plural(line.days, 'day')}`}</p>
                      {line.problem ? <p className="mt-1 font-medium text-bad">{line.problem}</p> : <p className="mt-1"><b>{rupees(line.rent)}</b> rent, {rupees(line.deposit)} deposit</p>}
                    </div>
                    <IconButton label={`Remove ${line.listing?.title ?? 'item'}`} onClick={() => cart.remove({ listingId: line.listingId, start: line.start, end: line.end })}><Trash2 className="size-5" /></IconButton>
                  </div>
                </motion.li>
              )) : <li className="skeleton my-5 h-28 rounded-2xl" />}
            </AnimatePresence>
          </ul>

          <h2 className="mt-10 text-2xl">How do you want to get it?</h2>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            {[{ value: false, title: 'Pick it up', text: 'Free. Meet the owner nearby.' }, { value: true, title: 'Get it delivered', text: `${rupees(99)} per item, to your door.` }].map((option) => (
              <label key={option.title} className={`flex cursor-pointer gap-3 rounded-2xl border-2 p-4 transition-colors has-focus-visible:outline-3 has-focus-visible:outline-brand ${delivery === option.value ? 'border-brand bg-brand-soft' : 'border-line hover:border-muted'}`}>
                <input type="radio" name="delivery" checked={delivery === option.value} onChange={() => setDelivery(option.value)} className="mt-1 size-5" />
                <span><b className="flex items-center gap-2">{option.title}{option.value && <Truck aria-hidden className="size-5" />}</b><span className="text-muted">{option.text}</span></span>
              </label>
            ))}
          </div>
          <div className="mt-6 grid gap-5">
            <Field id="phone" label="Mobile number" hint="The owner sees it after accepting." error={fieldError('phone')}>
              <input id="phone" type="tel" inputMode="numeric" autoComplete="tel-national" required pattern="[6-9][0-9]{9}" title="10-digit mobile number" maxLength={10} value={phone} onChange={(e) => setPhone(e.target.value)} aria-describedby="phone-note" className={inputClass} />
            </Field>
            <AnimatePresence initial={false}>
              {delivery && (
                <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }}>
                  <Field id="address" label="Delivery address" error={fieldError('address')}>
                    <textarea id="address" required minLength={10} maxLength={300} rows={3} autoComplete="street-address" value={address} onChange={(e) => setAddress(e.target.value)} className={inputClass} />
                  </Field>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>

        <aside aria-label="Summary" className="rounded-[2rem] border border-line bg-surface p-6 lg:sticky lg:top-24">
          <h2 className="text-2xl">Summary</h2>
          <div className="mt-4 flex gap-2">
            <label className="relative min-w-0 flex-1"><span className="sr-only">Coupon code</span><Tag aria-hidden className="absolute top-1/2 left-3.5 size-5 -translate-y-1/2 text-muted" /><input value={code} maxLength={16} onChange={(e) => setCode(e.target.value.toUpperCase())} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); setCoupon(code.trim()); } }} placeholder="Try WELCOME10" className={`${inputClass} pl-11`} /></label>
            <Button kind="outline" onClick={() => setCoupon(code.trim())}>Apply</Button>
          </div>
          {quote?.coupon.message && <p role="alert" className="mt-2 text-bad">{quote.coupon.message}</p>}
          <dl className="mt-5 space-y-2.5">
            <Row label="Rent">{rupees(quote?.rent ?? 0)}</Row>
            {Boolean(quote?.delivery) && <Row label="Delivery">{rupees(quote!.delivery)}</Row>}
            {Boolean(quote?.discount) && <Row label={`Coupon ${quote!.coupon.code}`}><span className="text-good">-{rupees(quote!.discount)}</span></Row>}
            <Row label="Deposit, comes back to you">{rupees(quote?.deposit ?? 0)}</Row>
            <div className="border-t border-line pt-3"><Row label="Pay now" strong><Money value={quote?.total ?? 0} /></Row></div>
          </dl>
          {create.error && !fieldError('phone') && !fieldError('address') && <p role="alert" className="mt-4 rounded-xl bg-bad-soft px-4 py-3 font-medium text-bad">{create.error.message}</p>}
          <Button type="submit" busy={create.isPending} disabled={blocked} className="mt-5 min-h-14 w-full text-lg">{user ? 'Continue to payment' : 'Log in to pay'}</Button>
          {blocked && quote && <p className="mt-2 text-muted">Remove or change the item with a problem first.</p>}
          <p className="mt-4 flex gap-2.5 text-muted"><ShieldCheck aria-hidden className="mt-0.5 size-5 shrink-0 text-good" />Cancel 2 or more days before the start and everything comes back.</p>
        </aside>
      </form>
      <PayWindow order={order} onClose={() => setOrder(null)} onPaid={(paid) => { setDone({ paid, orderId: order!.orderId }); setOrder(null); cart.clear(); queryClient.invalidateQueries(); window.scrollTo({ top: 0 }); }} />
    </div>
  );
}
