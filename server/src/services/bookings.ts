import { db, type Queryable } from '../db.ts';
import { HttpError } from '../middleware/errors.ts';
import { notify, tellChanged } from '../realtime.ts';
import type { BookingStatus, User } from '../types.ts';
import { type Action, canDo, type Party, RULES } from './booking-flow.ts';
import { isAutopilot } from './listings.ts';
import { cancelRefund, isLateCancel, settle, today } from './pricing.ts';

export interface Booking {
  id: number;
  order_id: number;
  listing_id: number;
  start_date: string;
  end_date: string;
  rent: number;
  discount: number;
  delivery_fee: number;
  deposit: number;
  status: BookingStatus;
  damage_amount: number;
  renter_id: number;
  renter_is_demo: boolean;
  owner_id: number;
  owner_is_demo: boolean;
  owner_email: string;
  title: string;
  instant_book: boolean;
}

const BOOKING = `
  SELECT b.*, o.renter_id, r.is_demo AS renter_is_demo, l.owner_id, w.is_demo AS owner_is_demo, w.email AS owner_email, l.title, l.instant_book
  FROM bookings b JOIN orders o ON o.id = b.order_id JOIN users r ON r.id = o.renter_id
  JOIN listings l ON l.id = b.listing_id JOIN users w ON w.id = l.owner_id`;

export const loadBookings = async (where: string, params: unknown[], at: Queryable = db) => (await at.query<Booking>(`${BOOKING} WHERE ${where}`, params)).rows;

const logEvent = (at: Queryable, id: number, status: string, note = '') =>
  at.query('INSERT INTO booking_events (booking_id, status, note) VALUES ($1, $2, $3)', [id, status, note]);

/** The person's side in this booking, or null when it is none of their business. */
export function partyOf(booking: Booking, user: User): Party | null {
  if (user.id === booking.renter_id) return 'renter';
  // A sample owner's account is open to everyone, so it never shows bookings made by real people
  if (user.id === booking.owner_id && user.is_demo === booking.renter_is_demo) return 'owner';
  if (user.role === 'admin' && user.is_demo === booking.renter_is_demo) return 'admin';
  return null;
}

/** After the payment: ask the owner, or accept at once for instant items and sample owners. */
export async function startBookings(orderId: number, at: Queryable) {
  const started = [];
  for (const booking of await loadBookings('b.order_id = $1 ORDER BY b.id', [orderId], at)) {
    const instant = booking.instant_book || isAutopilot(booking, booking.renter_is_demo);
    const status = instant ? 'accepted' : 'requested';
    await at.query('UPDATE bookings SET status = $2 WHERE id = $1', [booking.id, status]);
    await logEvent(at, booking.id, 'requested', 'Payment received');
    if (instant) await logEvent(at, booking.id, 'accepted', booking.instant_book ? 'Instant booking' : 'Accepted by the owner');
    started.push({ ...booking, status });
  }
  return started;
}

interface Input {
  amount?: number;
  note?: string;
}
const MESSAGES: Record<Action, (title: string) => string> = {
  accept: (t) => `${t}: your booking is accepted`,
  reject: (t) => `${t}: the owner could not accept. Your full payment is on its way back`,
  cancel: (t) => `${t}: the booking is cancelled`,
  handover: (t) => `${t}: handed over. Enjoy it`,
  return: (t) => `${t}: returned. Your deposit is on its way back`,
  'report-damage': (t) => `${t}: the owner reported damage`,
  'accept-claim': (t) => `${t}: the renter accepted the damage amount`,
  resolve: (t) => `${t}: the damage report is settled`,
};

export async function act(id: number, action: Action, user: User, input: Input) {
  const booking = await db.transaction(async (tx) => {
    // FOR UPDATE makes a second click wait, so one booking can never be refunded twice
    const [found] = await loadBookings('b.id = $1 FOR UPDATE OF b', [id], tx);
    const party = found && partyOf(found, user);
    if (!found || !party) throw new HttpError(404, 'This booking does not exist.');
    if (!canDo(action, party, found.status)) throw new HttpError(409, 'This step is not possible for the booking right now.');
    if (action === 'handover' && found.start_date > today()) throw new HttpError(409, 'You can hand it over from the first day of the booking.');

    const status = RULES[action].to;
    let money = { refund: 0, ownerPayout: 0 };
    let damage = found.damage_amount;
    let note = input.note ?? '';

    if (action === 'reject') money = cancelRefund(found, false);
    if (action === 'cancel') {
      const late = party === 'renter' && found.status === 'accepted' && isLateCancel(found.start_date);
      money = cancelRefund(found, late);
      note = `Cancelled by the ${party}${late ? ', less than 2 days before the start' : ''}`;
    }
    if (action === 'return') money = settle(found, 0);
    if (action === 'report-damage') {
      if (!input.amount || !note) throw new HttpError(400, 'Describe the damage and enter an amount.');
      if (input.amount > found.deposit) throw new HttpError(400, 'The amount cannot be more than the deposit.');
      damage = input.amount;
    }
    if (action === 'accept-claim') money = settle(found, found.damage_amount);
    if (action === 'resolve') {
      const settled = settle(found, input.amount ?? 0);
      money = settled;
      damage = settled.damage;
    }

    await tx.query(
      `UPDATE bookings SET status = $2, refund = $3, owner_payout = $4, damage_amount = $5,
         damage_note = CASE WHEN $6 THEN $7 ELSE damage_note END WHERE id = $1`,
      [id, status, money.refund, money.ownerPayout, damage, action === 'report-damage', note],
    );
    await logEvent(tx, id, status, note);
    return { ...found, status, party };
  });

  // The people in the booking hear about it, except the one who clicked
  const told = [booking.renter_id, booking.owner_id].filter((person) => person !== user.id);
  for (const person of told) {
    if (person === booking.owner_id && isAutopilot(booking, booking.renter_is_demo)) continue;
    await notify(person, MESSAGES[action](booking.title), `/bookings/${id}`);
  }
  tellChanged([booking.renter_id, booking.owner_id], ['bookings', 'listings']);
  return booking.status;
}

/** Sample owners cannot tap buttons, so their bookings start and end by date. Runs every hour. */
export async function runAutopilot() {
  const now = today();
  const due = await loadBookings(`(b.status = 'accepted' AND b.start_date <= $1) OR (b.status = 'active' AND b.end_date < $1)`, [now]);
  for (const booking of due.filter((b) => isAutopilot(b, b.renter_is_demo))) {
    const ended = booking.end_date < now;
    const money = ended ? settle(booking, 0) : { refund: 0, ownerPayout: 0 };
    const status = ended ? 'completed' : 'active';
    const { rows } = await db.query('UPDATE bookings SET status = $2, refund = $3, owner_payout = $4 WHERE id = $1 AND status = $5 RETURNING id', [
      booking.id, status, money.refund, money.ownerPayout, booking.status,
    ]);
    if (!rows[0]) continue;
    await logEvent(db, booking.id, status);
    await notify(booking.renter_id, MESSAGES[ended ? 'return' : 'handover'](booking.title), `/bookings/${booking.id}`);
  }
}
