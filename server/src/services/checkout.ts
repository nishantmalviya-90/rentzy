import { z } from 'zod';
import { db, type Queryable } from '../db.ts';
import { HttpError } from '../middleware/errors.ts';
import type { Listing, User } from '../types.ts';
import { visibleTo } from './listings.ts';
import { type Coupon, couponDiscount, daysBetween, DELIVERY_FEE, longStayPercent, rentFor, splitDiscount, today, addDays } from './pricing.ts';

export const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Choose a valid date.')
  .refine((value) => { const time = Date.parse(`${value}T00:00:00Z`); return !Number.isNaN(time) && new Date(time).toISOString().startsWith(value); }, 'Choose a valid date.');

export const cartBody = z.object({
  items: z.array(z.object({ listingId: z.int().positive(), start: isoDate, end: isoDate })).min(1, 'Your cart is empty.').max(10, 'You can book up to 10 items at once.'),
  coupon: z.string().trim().toUpperCase().max(20).optional(),
  delivery: z.boolean().default(false),
});
export type Cart = z.infer<typeof cartBody>;

/** How long an unpaid checkout keeps its dates. */
export const HOLD_MINUTES = 10;
export const FURTHEST_DAYS = 180;

/** Frees the dates of checkouts that were never paid. */
export async function releaseExpiredHolds() {
  await db.query(
    `WITH gone AS (
       UPDATE orders SET status = 'expired'
       WHERE status = 'awaiting' AND created_at < now() - make_interval(mins => $1) RETURNING id
     )
     UPDATE bookings SET status = 'expired' WHERE status = 'held' AND order_id IN (SELECT id FROM gone)`,
    [HOLD_MINUTES],
  );
}

type Row = Listing & { owner_is_demo: boolean; owner_email: string; owner_name: string };

/** Works out every price on the server. The browser only says which item and which dates, never how much. */
export async function quote(cart: Cart, user: User | null, at: Queryable = db) {
  const { rows } = await at.query<Row>(
    `SELECT l.*, o.is_demo AS owner_is_demo, o.email AS owner_email, o.name AS owner_name
     FROM listings l JOIN users o ON o.id = l.owner_id WHERE l.id = ANY($1) AND ${visibleTo(user)}`,
    [cart.items.map((item) => item.listingId)],
  );

  const lines = [];
  for (const item of cart.items) {
    const listing = rows.find((row) => row.id === item.listingId);
    if (!listing) {
      lines.push({ ...item, listing: null, days: 0, full: 0, saved: 0, rent: 0, savedPercent: 0, deposit: 0, delivery: 0, problem: 'This item is no longer available.' });
      continue;
    }
    const days = Math.max(daysBetween(item.start, item.end), 0);
    const money = rentFor(listing.price_per_day, days);
    lines.push({
      ...item, listing, days, ...money,
      savedPercent: longStayPercent(days),
      deposit: listing.deposit,
      delivery: cart.delivery ? DELIVERY_FEE : 0,
      problem: await findProblem(listing, item.start, item.end, days, user, at),
    });
  }

  const good = lines.filter((line) => !line.problem);
  const sum = (key: 'rent' | 'deposit' | 'delivery') => good.reduce((total, line) => total + line[key], 0);
  const rent = sum('rent');
  const coupon = await checkCoupon(cart.coupon, rent, user, at);
  const totals = { rent, deposit: sum('deposit'), delivery: sum('delivery'), discount: coupon.discount };
  return { lines, coupon, ...totals, total: totals.rent + totals.deposit + totals.delivery - totals.discount };
}

async function findProblem(listing: Row, start: string, end: string, days: number, user: User | null, at: Queryable) {
  if (days < 1) return 'The end date is before the start date.';
  if (start < today()) return 'The start date has passed. Choose new dates.';
  if (end > addDays(today(), FURTHEST_DAYS)) return 'Bookings open 6 months ahead. Choose earlier dates.';
  if (days < listing.min_days) return `The owner rents this for at least ${listing.min_days} days.`;
  if (days > listing.max_days) return `The owner rents this for at most ${listing.max_days} days.`;
  if (user?.id === listing.owner_id) return 'This is your own item.';
  if (user?.is_demo && !listing.owner_is_demo) return 'Demo accounts can only book showcase items.';
  const { rows } = await at.query(
    `SELECT 1 FROM bookings WHERE listing_id = $1 AND status IN ('held', 'requested', 'accepted', 'active')
     AND daterange(start_date, end_date, '[]') && daterange($2::date, $3::date, '[]') LIMIT 1`,
    [listing.id, start, end],
  );
  return rows[0] ? 'Someone has booked these dates. Choose other dates.' : null;
}

async function checkCoupon(code: string | undefined, rent: number, user: User | null, at: Queryable) {
  const none = { code: null as string | null, discount: 0, message: null as string | null };
  if (!code) return none;
  const { rows } = await at.query<Coupon>('SELECT * FROM coupons WHERE code = $1 AND active AND (NOT demo_only OR $2)', [code, user?.is_demo ?? false]);
  if (!rows[0]) return { ...none, message: 'This code does not work. Check the spelling.' };
  if (rent < rows[0].min_rent) return { ...none, message: `This code needs a rent of at least ₹${rows[0].min_rent.toLocaleString('en-IN')}.` };
  return { code: rows[0].code, discount: couponDiscount(rows[0], rent), message: null };
}

/** Saves an unpaid order and holds its dates. */
export async function createOrder(cart: Cart, contact: { address: string; phone: string }, user: User, gatewayRef: string) {
  await releaseExpiredHolds();
  try {
    return await db.transaction(async (tx) => {
      const priced = await quote(cart, user, tx);
      const bad = priced.lines.find((line) => line.problem);
      if (bad) throw new HttpError(409, `${bad.listing?.title ?? 'One item'}: ${bad.problem}`);
      const { rows } = await tx.query<{ id: number }>(
        `INSERT INTO orders (renter_id, coupon_code, delivery, address, phone, total, gateway_ref)
         VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id`,
        [user.id, priced.coupon.code, cart.delivery, contact.address, contact.phone, priced.total, gatewayRef],
      );
      const orderId = rows[0]!.id;
      const discounts = splitDiscount(priced.discount, priced.lines.map((line) => line.rent));
      for (const [i, line] of priced.lines.entries()) {
        await tx.query(
          `INSERT INTO bookings (order_id, listing_id, start_date, end_date, price_per_day, rent, discount, delivery_fee, deposit)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
          [orderId, line.listingId, line.start, line.end, line.listing!.price_per_day, line.rent, discounts[i], line.delivery, line.deposit],
        );
      }
      return { orderId, total: priced.total };
    });
  } catch (err) {
    // 23P01: the database's no_double_booking rule stopped a second booking that arrived at the same moment
    if ((err as { code?: string }).code === '23P01') throw new HttpError(409, 'Someone booked one of these items a moment ago. Choose other dates.');
    throw err;
  }
}
