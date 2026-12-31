import { Router } from 'express';
import { z } from 'zod';
import { db } from '../db.ts';
import { requireAdmin, requireAuth } from '../middleware/auth.ts';
import { HttpError } from '../middleware/errors.ts';
import { writeLimiter } from '../middleware/limits.ts';
import { notify, tellChanged } from '../realtime.ts';
import { CARD, CARD_FROM } from '../services/listings.ts';

const LAST_6_MONTHS = `generate_series(date_trunc('month', now()) - interval '5 months', date_trunc('month', now()), interval '1 month') AS m(month)`;
const idParam = z.coerce.number().int().positive().max(2 ** 31 - 1);

/** Numbers for the owner's dashboard. */
export const ownerRouter = Router();
ownerRouter.use(requireAuth);
ownerRouter.get('/summary', async (req, res) => {
  const mine = `FROM bookings b JOIN listings l ON l.id = b.listing_id JOIN orders o ON o.id = b.order_id
    JOIN users r ON r.id = o.renter_id JOIN users w ON w.id = l.owner_id WHERE l.owner_id = $1 AND r.is_demo = w.is_demo`;
  const [totals, months, top] = await Promise.all([
    db.query(
      `SELECT COALESCE(SUM(b.owner_payout), 0) AS earned,
         COALESCE(SUM(b.rent) FILTER (WHERE b.status IN ('accepted', 'active')), 0) AS upcoming_rent,
         COUNT(*) FILTER (WHERE b.status = 'requested') AS waiting,
         COUNT(*) FILTER (WHERE b.status = 'active') AS out_now,
         COUNT(*) FILTER (WHERE b.status = 'completed') AS completed ${mine}`, [req.user.id]),
    db.query(
      `SELECT to_char(m.month, 'Mon') AS month, COALESCE(SUM(e.owner_payout), 0) AS earned
       FROM ${LAST_6_MONTHS} LEFT JOIN (SELECT b.owner_payout, b.end_date ${mine}) e ON date_trunc('month', e.end_date) = date_trunc('month', m.month)
       GROUP BY m.month ORDER BY m.month`, [req.user.id]),
    db.query(
      `SELECT l.id, l.title, COUNT(*) AS rentals, SUM(b.owner_payout) AS earned ${mine} AND b.status = 'completed'
       GROUP BY l.id, l.title ORDER BY earned DESC LIMIT 5`, [req.user.id]),
  ]);
  res.json({ ...totals.rows[0], months: months.rows, top: top.rows });
});

/** Admin tools. The demo admin sees only demo people and the real admin only real ones: "x.is_demo = $1". */
export const adminRouter = Router();
adminRouter.use(requireAuth, requireAdmin);

const PAID = `bookings b JOIN orders o ON o.id = b.order_id JOIN users r ON r.id = o.renter_id JOIN listings l ON l.id = b.listing_id
  WHERE o.status = 'paid' AND r.is_demo = $1`;

adminRouter.get('/overview', async (req, res) => {
  const demo = [req.user.is_demo];
  const [totals, people, months, categories] = await Promise.all([
    db.query(
      `SELECT COALESCE(SUM(b.rent), 0) AS rent, COUNT(*) AS bookings,
         COALESCE(SUM(b.rent) FILTER (WHERE b.status = 'completed'), 0) AS completed_rent,
         COUNT(*) FILTER (WHERE b.status = 'active') AS out_now,
         COUNT(*) FILTER (WHERE b.status = 'disputed') AS disputes,
         COUNT(*) FILTER (WHERE b.status IN ('cancelled', 'rejected')) AS stopped FROM ${PAID}`, demo),
    db.query(
      `SELECT (SELECT COUNT(*) FROM users WHERE is_demo = $1 AND role = 'user') AS users,
         (SELECT COUNT(*) FROM listings l JOIN users u ON u.id = l.owner_id WHERE u.is_demo = $1 AND l.status = 'live') AS live,
         (SELECT COUNT(*) FROM listings l JOIN users u ON u.id = l.owner_id WHERE u.is_demo = $1 AND l.status = 'review') AS review`, demo),
    db.query(
      `SELECT to_char(m.month, 'Mon') AS month, COALESCE(SUM(p.rent), 0) AS rent, COUNT(p.rent) AS bookings
       FROM ${LAST_6_MONTHS} LEFT JOIN (SELECT b.rent, b.start_date FROM ${PAID} AND b.status NOT IN ('cancelled', 'rejected')) p
         ON date_trunc('month', p.start_date) = date_trunc('month', m.month)
       GROUP BY m.month ORDER BY m.month`, demo),
    db.query(`SELECT l.category, SUM(b.rent) AS rent, COUNT(*) AS bookings FROM ${PAID} AND b.status NOT IN ('cancelled', 'rejected') GROUP BY l.category ORDER BY rent DESC`, demo),
  ]);
  res.json({ ...totals.rows[0], ...people.rows[0], months: months.rows, categories: categories.rows });
});

adminRouter.get('/users', async (req, res) => {
  const { rows } = await db.query(
    `SELECT u.id, u.name, u.email, u.city, u.suspended, u.created_at,
       (SELECT COUNT(*) FROM listings l WHERE l.owner_id = u.id AND l.status <> 'archived') AS listings,
       (SELECT COUNT(*) FROM orders o WHERE o.renter_id = u.id AND o.status = 'paid') AS orders
     FROM users u WHERE u.is_demo = $1 AND u.role = 'user' ORDER BY u.created_at DESC, u.id DESC LIMIT 200`, [req.user.is_demo]);
  res.json({ users: rows });
});

adminRouter.post('/users/:id/suspend', writeLimiter, async (req, res) => {
  const { suspended } = z.object({ suspended: z.boolean() }).parse(req.body);
  const { rows } = await db.query<{ showcase: boolean; email: string }>(
    `SELECT u.email, EXISTS (SELECT 1 FROM listings l WHERE l.owner_id = u.id AND l.seed_key IS NOT NULL) AS showcase
     FROM users u WHERE u.id = $1 AND u.is_demo = $2 AND u.role = 'user'`, [idParam.parse(req.params.id), req.user.is_demo]);
  if (!rows[0]) throw new HttpError(404, 'This user does not exist.');
  if (rows[0].showcase || rows[0].email.startsWith('riya@demo')) throw new HttpError(403, 'The demo needs this account. Try Vikram Rao instead.');
  await db.query('UPDATE users SET suspended = $2 WHERE id = $1', [idParam.parse(req.params.id), suspended]);
  res.json({ suspended });
});

adminRouter.get('/listings', async (req, res) => {
  const { rows } = await db.query(
    `SELECT ${CARD}, l.description FROM ${CARD_FROM} WHERE o.is_demo = $1 AND l.status <> 'archived' ORDER BY (l.status = 'review') DESC, l.created_at DESC, l.id DESC LIMIT 200`, [req.user.is_demo]);
  res.json({ listings: rows });
});

adminRouter.post('/listings/:id/review', writeLimiter, async (req, res) => {
  const { approve } = z.object({ approve: z.boolean() }).parse(req.body);
  const { rows } = await db.query<{ owner_id: number; title: string; status: string }>(
    `UPDATE listings l SET status = $2 FROM users u
     WHERE l.id = $1 AND u.id = l.owner_id AND u.is_demo = $3 AND l.status = 'review' RETURNING l.owner_id, l.title, l.status`,
    [idParam.parse(req.params.id), approve ? 'live' : 'rejected', req.user.is_demo]);
  if (!rows[0]) throw new HttpError(409, 'This listing is not waiting for review.');
  await notify(rows[0].owner_id, approve ? `${rows[0].title} is live now` : `${rows[0].title} was not approved. Edit it and send it again`, '/owner/items');
  tellChanged([rows[0].owner_id], ['listings']);
  res.json({ status: rows[0].status });
});

adminRouter.get('/bookings', async (req, res) => {
  const { rows } = await db.query(
    `SELECT b.id, b.status, b.start_date, b.end_date, b.rent, b.deposit, b.damage_amount, b.damage_note, l.title, r.name AS renter_name, w.name AS owner_name
     FROM bookings b JOIN orders o ON o.id = b.order_id JOIN users r ON r.id = o.renter_id JOIN listings l ON l.id = b.listing_id JOIN users w ON w.id = l.owner_id
     WHERE o.status = 'paid' AND r.is_demo = $1 ORDER BY (b.status = 'disputed') DESC, b.id DESC LIMIT 200`, [req.user.is_demo]);
  res.json({ bookings: rows });
});

adminRouter.get('/coupons', async (req, res) => {
  const { rows } = await db.query(
    `SELECT c.code, c.percent, c.max_discount, c.min_rent, c.active, c.demo_only,
       (SELECT COUNT(*) FROM orders o JOIN users r ON r.id = o.renter_id WHERE o.coupon_code = c.code AND o.status = 'paid' AND r.is_demo = $1) AS used
     FROM coupons c WHERE NOT c.demo_only OR $1 ORDER BY c.created_at, c.code`, [req.user.is_demo]);
  res.json({ coupons: rows });
});

adminRouter.post('/coupons', writeLimiter, async (req, res) => {
  const body = z.object({
    code: z.string().trim().toUpperCase().regex(/^[A-Z0-9]{4,16}$/, 'Use 4 to 16 letters and numbers.'),
    percent: z.int().min(1, 'Enter a percent from 1 to 90.').max(90, 'Enter a percent from 1 to 90.'),
    max_discount: z.int().min(1, 'Enter the largest discount in rupees.').max(100_000),
    min_rent: z.int().min(0).max(1_000_000),
  }).parse(req.body);
  const { rows } = await db.query(
    `INSERT INTO coupons (code, percent, max_discount, min_rent, demo_only) VALUES ($1, $2, $3, $4, $5) ON CONFLICT DO NOTHING RETURNING code`,
    [body.code, body.percent, body.max_discount, body.min_rent, req.user.is_demo]);
  if (!rows[0]) throw new HttpError(409, 'This code already exists.');
  res.status(201).json(rows[0]);
});

adminRouter.post('/coupons/:code/active', writeLimiter, async (req, res) => {
  const { active } = z.object({ active: z.boolean() }).parse(req.body);
  // The demo admin can switch only codes made in the demo, because the others work for everyone
  const { rows } = await db.query('UPDATE coupons SET active = $2 WHERE code = $1 AND (demo_only OR NOT $3) RETURNING active', [req.params.code, active, req.user.is_demo]);
  if (!rows[0]) throw new HttpError(403, 'The demo cannot change this code. Create your own to try it.');
  res.json(rows[0]);
});
