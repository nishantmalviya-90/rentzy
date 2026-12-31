import { Router } from 'express';
import { z } from 'zod';
import { db } from '../db.ts';
import { requireAuth } from '../middleware/auth.ts';
import { HttpError } from '../middleware/errors.ts';
import { writeLimiter } from '../middleware/limits.ts';
import { notify } from '../realtime.ts';
import { ACTIONS, allowedActions } from '../services/booking-flow.ts';
import { act, loadBookings, partyOf } from '../services/bookings.ts';
import { isAutopilot } from '../services/listings.ts';
import { cancelRefund, isLateCancel } from '../services/pricing.ts';

export const bookingsRouter = Router();
bookingsRouter.use(requireAuth);

const ROW = `
  b.id, b.order_id, b.listing_id, b.start_date, b.end_date, b.rent, b.discount, b.delivery_fee, b.deposit, b.status, b.refund,
  b.damage_amount, b.damage_note, b.owner_payout, b.created_at, l.title, l.category, l.photos, l.city, l.area,
  l.owner_id, w.name AS owner_name, o.renter_id, r.name AS renter_name, o.delivery,
  EXISTS (SELECT 1 FROM reviews v WHERE v.booking_id = b.id) AS reviewed`;
const FROM = `
  bookings b JOIN orders o ON o.id = b.order_id JOIN users r ON r.id = o.renter_id
  JOIN listings l ON l.id = b.listing_id JOIN users w ON w.id = l.owner_id`;

bookingsRouter.get('/', async (req, res) => {
  const { as } = z.object({ as: z.enum(['renter', 'owner']).default('renter') }).parse(req.query);
  const mine = as === 'renter' ? 'o.renter_id = $1' : 'l.owner_id = $1 AND r.is_demo = w.is_demo';
  const { rows } = await db.query(
    `SELECT ${ROW} FROM ${FROM} WHERE ${mine} AND b.status NOT IN ('held', 'expired') ORDER BY b.created_at DESC, b.id DESC LIMIT 200`,
    [req.user.id],
  );
  res.json({ bookings: rows });
});

const idParam = z.coerce.number().int().positive().max(2 ** 31 - 1);

bookingsRouter.get('/:id', async (req, res) => {
  const id = idParam.safeParse(req.params.id).data ?? 0;
  const [booking] = await loadBookings('b.id = $1', [id]);
  const party = booking && partyOf(booking, req.user);
  if (!booking || !party || ['held', 'expired'].includes(booking.status)) throw new HttpError(404, 'This booking does not exist.');
  const [{ rows }, events] = await Promise.all([
    db.query(`SELECT ${ROW}, o.address, o.phone FROM ${FROM} WHERE b.id = $1`, [id]),
    db.query('SELECT status, note, created_at FROM booking_events WHERE booking_id = $1 ORDER BY id', [id]),
  ]);
  const row = rows[0]!;
  // The owner needs the address and phone number only once the booking is on
  if (party === 'owner' && !['accepted', 'active', 'disputed'].includes(booking.status)) row.address = row.phone = '';
  const late = party === 'renter' && booking.status === 'accepted' && isLateCancel(booking.start_date);
  res.json({
    booking: row, events: events.rows, party, actions: allowedActions(party, booking.status),
    cancelRefund: cancelRefund(booking, late).refund,
    autopilot: isAutopilot(booking, booking.renter_is_demo),
  });
});

const actionBody = z.object({
  amount: z.int('Enter a whole rupee amount.').min(0).max(1_000_000).optional(),
  note: z.string().trim().max(500).optional(),
}).default({});

bookingsRouter.post('/:id/actions/:action', writeLimiter, async (req, res) => {
  const action = z.enum(ACTIONS).parse(req.params.action);
  const status = await act(idParam.parse(req.params.id), action, req.user, actionBody.parse(req.body ?? {}));
  res.json({ status });
});

bookingsRouter.post('/:id/review', writeLimiter, async (req, res) => {
  const body = z.object({
    rating: z.int('Choose a star rating.').min(1, 'Choose a star rating.').max(5),
    body: z.string().trim().min(5, 'Write at least 5 characters.').max(600),
  }).parse(req.body);
  const [booking] = await loadBookings('b.id = $1', [idParam.parse(req.params.id)]);
  if (!booking || booking.renter_id !== req.user.id) throw new HttpError(404, 'This booking does not exist.');
  if (booking.status !== 'completed') throw new HttpError(409, 'You can review an item after you return it.');
  const { rows } = await db.query(
    'INSERT INTO reviews (listing_id, booking_id, author_id, rating, body) VALUES ($1, $2, $3, $4, $5) ON CONFLICT (booking_id) DO NOTHING RETURNING id',
    [booking.listing_id, booking.id, req.user.id, body.rating, body.body],
  );
  if (!rows[0]) throw new HttpError(409, 'You have already reviewed this booking.');
  if (!isAutopilot(booking, booking.renter_is_demo)) await notify(booking.owner_id, `New ${body.rating}-star review: ${booking.title}`, `/items/${booking.listing_id}`);
  res.status(201).json({ ok: true });
});
