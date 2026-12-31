import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, FileText, Star } from 'lucide-react';
import { motion } from 'motion/react';
import { useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router';
import { Photo } from '../components/Photo.tsx';
import { Button, buttonClass, Field, inputClass, LoadError, Modal, Row, StatusChip, useTitle } from '../components/ui.tsx';
import { api } from '../lib/api.ts';
import { dayText, firstName, rangeText, rupees } from '../lib/format.ts';
import { useToast } from '../lib/toast.tsx';
import type { Action, BookingPage, BookingStatus } from '../lib/types.ts';

const BUTTONS: Record<Action, { text: string; done: string; kind?: 'primary' | 'outline' | 'danger' }> = {
  accept: { text: 'Accept', done: 'Booking accepted' },
  reject: { text: 'Decline', done: 'Booking declined, the renter gets everything back', kind: 'outline' },
  handover: { text: 'I handed it over', done: 'Handed over' },
  return: { text: 'It came back fine', done: 'Returned, the deposit goes back' },
  'report-damage': { text: 'Report damage', done: 'Damage reported', kind: 'outline' },
  'accept-claim': { text: 'Agree and close', done: 'Settled' },
  resolve: { text: 'Settle this report', done: 'Settled' },
  cancel: { text: 'Cancel booking', done: 'Booking cancelled', kind: 'danger' },
};

/** Runs one booking step and refreshes every list that shows bookings. */
export function useBookingAction(id: number) {
  const queryClient = useQueryClient();
  const showToast = useToast();
  return useMutation({
    mutationFn: ({ action, ...body }: { action: Action; amount?: number; note?: string }) => api.post(`/bookings/${id}/actions/${action}`, body),
    onSuccess: (_data, { action }) => showToast(BUTTONS[action].done),
    onError: (err) => showToast(err.message, { tone: 'error' }),
    onSettled: () => Promise.all([queryClient.invalidateQueries({ queryKey: ['bookings'] }), queryClient.invalidateQueries({ queryKey: ['admin'] })]),
  });
}

const PATH: BookingStatus[] = ['requested', 'accepted', 'active', 'completed'];
const STEP: Record<BookingStatus, string> = { requested: 'Paid and requested', accepted: 'Accepted', active: 'Handed over', disputed: 'Damage reported', completed: 'Returned and settled', rejected: 'Declined', cancelled: 'Cancelled' };

function Timeline({ page }: { page: BookingPage }) {
  const done = page.events.map((e) => e.status);
  const stopped = done.some((s) => s === 'rejected' || s === 'cancelled');
  const ahead = stopped ? [] : PATH.filter((s) => !done.includes(s));
  return (
    <ol className="mt-5">
      {page.events.map((event, i) => (
        <li key={i} className="relative flex gap-4 pb-6">
          {(i < page.events.length - 1 || ahead.length > 0) && <motion.span aria-hidden initial={{ scaleY: 0 }} animate={{ scaleY: 1 }} transition={{ delay: 0.15 + i * 0.15 }} className={`absolute top-8 bottom-0 left-[0.95rem] w-1 origin-top ${i < page.events.length - 1 ? 'bg-brand' : 'bg-line'}`} />}
          <motion.span aria-hidden initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ delay: i * 0.15, type: 'spring', stiffness: 400, damping: 18 }} className="aurora relative grid size-8 shrink-0 place-items-center rounded-xl"><Check className="size-5" /></motion.span>
          <div><p className="font-semibold">{STEP[event.status]}</p><p className="text-muted">{new Date(event.created_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}{event.note && `. ${event.note}`}</p></div>
        </li>
      ))}
      {ahead.map((status, i) => (
        <li key={status} className="relative flex gap-4 pb-6 text-muted">
          {i < ahead.length - 1 && <span aria-hidden className="absolute top-8 bottom-0 left-[0.95rem] w-1 bg-line" />}
          <span aria-hidden className="relative size-8 shrink-0 rounded-xl border-4 border-line bg-page" /><p className="pt-0.5">{STEP[status]}</p>
        </li>
      ))}
    </ol>
  );
}

function ReviewForm({ id }: { id: number }) {
  const [rating, setRating] = useState(0);
  const [hover, setHover] = useState(0);
  const [text, setText] = useState('');
  const queryClient = useQueryClient();
  const showToast = useToast();
  const send = useMutation({
    mutationFn: () => api.post(`/bookings/${id}/review`, { rating, body: text }),
    onSuccess: () => { showToast('Review published'); queryClient.invalidateQueries({ queryKey: ['bookings'] }); queryClient.invalidateQueries({ queryKey: ['listings'] }); },
  });
  return (
    <form onSubmit={(event) => { event.preventDefault(); send.mutate(); }} className="rounded-3xl bg-sunk p-5 sm:p-6">
      <h2 className="text-2xl">How was it?</h2>
      <div role="radiogroup" aria-label="Rating" className="mt-3 flex gap-1" onMouseLeave={() => setHover(0)}>
        {[1, 2, 3, 4, 5].map((n) => (
          <motion.button key={n} type="button" role="radio" aria-checked={rating === n} aria-label={`${n} star${n > 1 ? 's' : ''}`} whileTap={{ scale: 0.8 }} animate={{ scale: rating === n ? [1, 1.35, 1] : 1 }} onMouseEnter={() => setHover(n)} onClick={() => setRating(n)} className="p-1">
            <Star aria-hidden className={`size-9 transition-colors ${n <= (hover || rating) ? 'fill-current text-star' : 'text-muted'}`} />
          </motion.button>
        ))}
      </div>
      <label htmlFor="review" className="mt-3 mb-1.5 block font-semibold">Your review</label>
      <textarea id="review" required minLength={5} maxLength={600} rows={3} value={text} onChange={(e) => setText(e.target.value)} className={inputClass} />
      {send.error && <p role="alert" className="mt-2 text-bad">{send.error.message}</p>}
      <Button type="submit" busy={send.isPending} disabled={!rating} className="mt-3">Publish review</Button>
    </form>
  );
}

export function BookingDetail() {
  const id = Number(useParams().id);
  const { data: page, error, refetch } = useQuery({ queryKey: ['bookings', id], queryFn: () => api.get<BookingPage>(`/bookings/${id}`) });
  const act = useBookingAction(id);
  const [ask, setAsk] = useState<Action | null>(null);
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  useTitle(page?.booking.title ?? 'Booking');
  if (error && !page) return <LoadError error={error} retry={refetch} />;
  if (!page) return <div role="status" aria-label="Loading booking" className="wrap pt-12"><div className="skeleton h-96 rounded-3xl" /></div>;
  const { booking: b, party, actions, autopilot } = page;
  const renter = party === 'renter';
  // Declining and cancelling do the same for a request, so the owner sees only one of them
  const shown = actions.filter((a) => !(a === 'cancel' && actions.includes('reject')));

  function start(action: Action) {
    if (action === 'cancel' || action === 'reject' || action === 'report-damage' || action === 'resolve') {
      setAmount(action === 'resolve' ? String(b.damage_amount) : '');
      setNote('');
      setAsk(action);
    } else act.mutate({ action });
  }
  function confirm(event: FormEvent) {
    event.preventDefault();
    act.mutate({ action: ask!, ...(ask !== 'cancel' && ask !== 'reject' && { amount: Number(amount) }), ...(note && { note }) }, { onSuccess: () => setAsk(null) });
  }
  const next = b.status === 'requested' ? (renter ? `${firstName(b.owner_name)} has to say yes. You get everything back if not.` : 'Answer soon, the renter is waiting.')
    : b.status === 'accepted' ? (renter ? (autopilot ? `This showcase booking starts by itself on ${dayText(b.start_date)}.` : `Meet ${firstName(b.owner_name)} on ${dayText(b.start_date)}. They confirm the handover.`) : `Meet ${firstName(b.renter_name)} on ${dayText(b.start_date)}, check the item together, then confirm the handover.`)
    : b.status === 'active' ? (renter ? `Bring it back on ${dayText(b.end_date)}. Your deposit returns when the owner confirms.` : `Due back on ${dayText(b.end_date)}. Check it before you confirm.`)
    : b.status === 'disputed' ? (renter ? `The owner asks for ${rupees(b.damage_amount)} from your deposit. Agree, or wait for an admin to decide.` : party === 'owner' ? 'The renter can agree. If not, an admin decides.' : 'Read the report and decide how much the owner gets.')
    : null;

  return (
    <div className="wrap max-w-5xl! pt-8 sm:pt-12">
      <div className="flex flex-wrap items-center gap-5 sm:flex-nowrap">
        <Photo src={b.photos[0]} category={b.category} alt="" eager className="size-28 shrink-0 rounded-3xl sm:size-36" />
        <div className="min-w-0">
          <StatusChip value={b.status} />
          <h1 className="mt-2 text-3xl sm:text-4xl">{b.title}</h1>
          <p className="mt-1 text-lg text-muted">{rangeText(b.start_date, b.end_date)}, {renter ? `from ${b.owner_name}` : `for ${b.renter_name}`}</p>
        </div>
      </div>
      {(next || shown.length > 0) && (
        <div className="mt-7 rounded-3xl bg-brand-soft p-5 sm:p-6">
          {next && <p className="text-lg font-medium">{next}</p>}
          {b.damage_note && b.status === 'disputed' && <p className="mt-2">Owner's note: {b.damage_note}</p>}
          {shown.length > 0 && <div className="mt-4 flex flex-wrap gap-3">{shown.map((action) => <Button key={action} kind={BUTTONS[action].kind} busy={act.isPending && act.variables?.action === action} disabled={act.isPending} onClick={() => start(action)}>{BUTTONS[action].text}</Button>)}</div>}
        </div>
      )}
      <div className="mt-10 grid gap-10 md:grid-cols-2 md:gap-16">
        <section><h2 className="text-2xl">Progress</h2><Timeline key={page.events.length} page={page} /></section>
        <section>
          <h2 className="text-2xl">Money</h2>
          <dl className="mt-5 space-y-2.5">
            <Row label="Rent">{rupees(b.rent)}</Row>
            {renter && b.discount > 0 && <Row label="Coupon">-{rupees(b.discount)}</Row>}
            {b.delivery_fee > 0 && <Row label="Delivery">{rupees(b.delivery_fee)}</Row>}
            <Row label="Deposit">{rupees(b.deposit)}</Row>
            {renter && <Row label="You paid" strong>{rupees(b.rent - b.discount + b.delivery_fee + b.deposit)}</Row>}
            {b.status === 'completed' && b.damage_amount > 0 && <Row label="Damage, taken from the deposit">{rupees(b.damage_amount)}</Row>}
            {b.refund > 0 && <Row label={renter ? 'Refunded to you' : 'Refunded to the renter'}><span className="text-good">{rupees(b.refund)}</span></Row>}
            {!renter && b.owner_payout > 0 && <Row label={party === 'owner' ? 'You earned' : 'Owner earned'} strong>{rupees(b.owner_payout)}</Row>}
            {party === 'owner' && !b.owner_payout && ['requested', 'accepted', 'active'].includes(b.status) && <Row label="You will earn, after our 10% fee" strong>{rupees(b.rent - Math.round(b.rent * 0.1))}</Row>}
          </dl>
          {(b.phone || b.address) && !renter && <p className="mt-6 rounded-2xl bg-sunk p-4"><b>{b.delivery ? 'Deliver to' : 'Pickup'}</b><br />{b.address && <>{b.address}<br /></>}{b.renter_name}, {b.phone}</p>}
          <div className="mt-6 flex flex-wrap gap-3">
            {renter && <a href={`/api/orders/${b.order_id}/invoice.pdf`} className={buttonClass('outline')}><FileText aria-hidden className="size-5" />Download invoice</a>}
            <Link to={`/items/${b.listing_id}`} className={buttonClass('outline')}>{renter ? 'Rent it again' : 'Open the item'}</Link>
          </div>
        </section>
      </div>
      {renter && b.status === 'completed' && <div className="mt-12">{b.reviewed ? <p className="rounded-3xl bg-good-soft p-5 font-medium text-good">Thanks, your review is on the item page.</p> : <ReviewForm id={id} />}</div>}

      <Modal open={ask !== null} onClose={() => setAsk(null)} title={ask === 'cancel' ? 'Cancel this booking?' : ask === 'reject' ? 'Decline this request?' : ask === 'resolve' ? 'Settle the damage report' : 'Report damage'}>
        <form onSubmit={confirm} className="grid gap-5">
          {ask === 'cancel' && <p>{renter ? <>You get <b>{rupees(page.cancelRefund)}</b> back. {page.cancelRefund < b.rent - b.discount + b.delivery_fee + b.deposit && 'It starts in less than 2 days, so half of the rent goes to the owner.'}</> : 'The renter gets the full amount back.'}</p>}
          {ask === 'reject' && <p>{firstName(b.renter_name)} gets the full amount back and the dates become free.</p>}
          {(ask === 'report-damage' || ask === 'resolve') && (
            <>
              <Field id="amount" label={ask === 'resolve' ? 'The owner gets' : 'Amount you ask for'} hint={`In rupees, up to the deposit of ${rupees(b.deposit)}. The rest goes back to the renter.`}>
                <input id="amount" type="number" inputMode="numeric" required min={ask === 'resolve' ? 0 : 1} max={b.deposit} step={1} value={amount} onChange={(e) => setAmount(e.target.value)} aria-describedby="amount-note" className={inputClass} />
              </Field>
              <Field id="note" label={ask === 'resolve' ? 'Reason' : 'What happened?'}><textarea id="note" required maxLength={500} rows={3} value={note} onChange={(e) => setNote(e.target.value)} className={inputClass} /></Field>
            </>
          )}
          <div className="flex gap-3">
            <Button kind="outline" className="flex-1" onClick={() => setAsk(null)}>Go back</Button>
            <Button type="submit" kind={ask === 'cancel' ? 'danger' : 'primary'} busy={act.isPending} className="flex-1">{ask === 'resolve' ? 'Settle' : ask ? BUTTONS[ask].text : ''}</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
