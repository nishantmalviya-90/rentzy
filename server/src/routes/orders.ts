import { Router } from 'express';
import { z } from 'zod';
import { db } from '../db.ts';
import { requireAuth, viewer } from '../middleware/auth.ts';
import { HttpError } from '../middleware/errors.ts';
import { writeLimiter } from '../middleware/limits.ts';
import { notify, tellChanged } from '../realtime.ts';
import { loadBookings, startBookings } from '../services/bookings.ts';
import { cartBody, createOrder, HOLD_MINUTES, quote, releaseExpiredHolds } from '../services/checkout.ts';
import { sendInvoice } from '../services/invoice.ts';
import { isAutopilot } from '../services/listings.ts';
import { charge, isGenuine, newGatewayRef } from '../services/test-gateway.ts';
import type { User } from '../types.ts';

export const ordersRouter = Router();

/** Prices for the cart and for the date picker on an item page. Visitors can use it too. */
ordersRouter.post('/quote', async (req, res) => {
  const user = await viewer(req);
  const cart = cartBody.parse(req.body);
  await releaseExpiredHolds();
  const { lines, ...rest } = await quote(cart, user);
  res.json({
    ...rest,
    lines: lines.map(({ listing, ...line }) => ({
      ...line,
      listing: listing && { id: listing.id, title: listing.title, category: listing.category, photos: listing.photos, city: listing.city, area: listing.area, owner_name: listing.owner_name, price_per_day: listing.price_per_day, instant_book: listing.instant_book },
    })),
  });
});

ordersRouter.use(requireAuth);

const orderBody = cartBody.extend({
  address: z.string().trim().max(300).default(''),
  phone: z.string().trim().regex(/^[6-9]\d{9}$/, 'Enter a 10-digit mobile number.'),
}).refine((b) => !b.delivery || b.address.length >= 10, { path: ['address'], message: 'Enter the full delivery address.' });

ordersRouter.post('/', writeLimiter, async (req, res) => {
  const { address, phone, ...cart } = orderBody.parse(req.body);
  const created = await createOrder(cart, { address: cart.delivery ? address : '', phone }, req.user, newGatewayRef());
  res.status(201).json({ ...created, holdMinutes: HOLD_MINUTES });
});

interface Order {
  id: number;
  renter_id: number;
  status: string;
  gateway_ref: string;
}
async function ownOrder(id: unknown, user: User) {
  const { rows } = await db.query<Order>('SELECT * FROM orders WHERE id = $1 AND renter_id = $2', [Number(id) || 0, user.id]);
  if (!rows[0]) throw new HttpError(404, 'This order does not exist.');
  return rows[0];
}

/** Plays the part of the payment company. With a real gateway this step happens on their website. */
ordersRouter.post('/:id/test-charge', writeLimiter, async (req, res) => {
  const { succeed } = z.object({ succeed: z.boolean() }).parse(req.body);
  const order = await ownOrder(req.params.id, req.user);
  const payment = charge(order.gateway_ref, succeed);
  if (!payment) throw new HttpError(402, 'The test payment was declined. Nothing was charged and your dates are still held.');
  res.json(payment);
});

ordersRouter.post('/:id/verify', writeLimiter, async (req, res) => {
  const { paymentId, signature } = z.object({ paymentId: z.string().max(80), signature: z.string().max(200) }).parse(req.body);
  const order = await ownOrder(req.params.id, req.user);
  if (!isGenuine(order.gateway_ref, paymentId, signature)) throw new HttpError(400, 'This payment could not be verified.');
  await releaseExpiredHolds();
  const started = await db.transaction(async (tx) => {
    // Only the first of two quick clicks changes the row, so an order can never be paid twice
    const { rows } = await tx.query(
      `UPDATE orders SET status = 'paid', payment_id = $2, paid_at = now() WHERE id = $1 AND status = 'awaiting' RETURNING id`,
      [order.id, paymentId],
    );
    if (!rows[0]) return null;
    return startBookings(order.id, tx);
  });
  if (!started) {
    const now = await ownOrder(order.id, req.user);
    if (now.status !== 'paid') throw new HttpError(409, 'The time to pay ran out and the dates were released. Go back to your cart and try again.');
  }
  for (const booking of started ?? []) {
    if (isAutopilot(booking, booking.renter_is_demo)) continue;
    const text = booking.status === 'accepted' ? 'New instant booking' : 'New booking request';
    await notify(booking.owner_id, `${text}: ${booking.title}`, `/bookings/${booking.id}`);
  }
  tellChanged([req.user.id, ...(started ?? []).map((b) => b.owner_id)], ['bookings', 'listings']);
  const bookings = await loadBookings('b.order_id = $1 ORDER BY b.id', [order.id]);
  res.json({ bookings: bookings.map(({ id, status, title }) => ({ id, status, title })) });
});

ordersRouter.get('/:id/invoice.pdf', async (req, res) => {
  const order = await ownOrder(req.params.id, req.user);
  if (order.status !== 'paid') throw new HttpError(409, 'The invoice is ready after the payment.');
  await sendInvoice(order.id, res);
});
