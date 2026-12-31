import { Router } from 'express';
import { z } from 'zod';
import { db } from '../db.ts';
import { requireAuth, viewer } from '../middleware/auth.ts';
import { HttpError } from '../middleware/errors.ts';
import { writeLimiter } from '../middleware/limits.ts';
import { isoDate, releaseExpiredHolds } from '../services/checkout.ts';
import { CARD, CARD_FROM, visibleTo } from '../services/listings.ts';
import { today } from '../services/pricing.ts';
import { CATEGORIES, type Listing, type User } from '../types.ts';

export const listingsRouter = Router();

const SORTS = {
  popular: 'COALESCE(r.reviews, 0) DESC, l.id',
  rating: 'COALESCE(r.rating, 0) DESC, COALESCE(r.reviews, 0) DESC, l.id',
  'price-low': 'l.price_per_day, l.id',
  'price-high': 'l.price_per_day DESC, l.id',
  newest: 'l.created_at DESC, l.id DESC',
} as const;

const searchQuery = z.object({
  q: z.string().trim().max(80).default(''),
  category: z.enum(CATEGORIES).optional(),
  city: z.string().max(60).optional(),
  min: z.coerce.number().int().min(0).optional(),
  max: z.coerce.number().int().min(0).optional(),
  rating: z.coerce.number().min(0).max(5).optional(),
  instant: z.literal('1').optional(),
  start: isoDate.optional(),
  end: isoDate.optional(),
  sort: z.enum(Object.keys(SORTS) as [keyof typeof SORTS]).default('popular'),
  page: z.coerce.number().int().min(1).max(500).default(1),
  size: z.coerce.number().int().min(1).max(60).default(12),
});

listingsRouter.get('/', async (req, res) => {
  const user = await viewer(req);
  const f = searchQuery.parse(req.query);
  const params: unknown[] = [];
  const where = [visibleTo(user)];
  // Every value goes in as a numbered parameter, never inside the SQL text, so it cannot change the query
  const add = (value: unknown, sql: (slot: string) => string) => where.push(sql(`$${params.push(value)}`));

  for (const word of f.q.split(/\s+/).filter(Boolean).slice(0, 6)) {
    add(`%${word.replace(/[\\%_]/g, '\\$&')}%`, (s) => `(l.title || ' ' || l.category || ' ' || l.description || ' ' || l.area || ' ' || l.city) ILIKE ${s}`);
  }
  if (f.category) add(f.category, (s) => `l.category = ${s}`);
  if (f.city) add(f.city, (s) => `l.city = ${s}`);
  if (f.min !== undefined) add(f.min, (s) => `l.price_per_day >= ${s}`);
  if (f.max !== undefined) add(f.max, (s) => `l.price_per_day <= ${s}`);
  if (f.rating) add(f.rating, (s) => `r.rating >= ${s}`);
  if (f.instant) where.push('l.instant_book');
  if (f.start && f.end && f.start <= f.end) {
    await releaseExpiredHolds();
    const from = `$${params.push(f.start)}::date`;
    const to = `$${params.push(f.end)}::date`;
    where.push(`(${to} - ${from} + 1) BETWEEN l.min_days AND l.max_days`);
    where.push(`NOT EXISTS (SELECT 1 FROM bookings b WHERE b.listing_id = l.id AND b.status IN ('held', 'requested', 'accepted', 'active')
      AND daterange(b.start_date, b.end_date, '[]') && daterange(${from}, ${to}, '[]'))`);
  }

  const { rows } = await db.query<{ total: number }>(
    `SELECT ${CARD}, COUNT(*) OVER () AS total FROM ${CARD_FROM} WHERE ${where.join(' AND ')}
     ORDER BY ${SORTS[f.sort]} LIMIT ${f.size} OFFSET ${(f.page - 1) * f.size}`,
    params,
  );
  const total = rows[0]?.total ?? 0;
  res.json({ listings: rows.map(({ total: _total, ...card }) => card), total, pages: Math.max(1, Math.ceil(total / f.size)) });
});

/** Counts for the home page and the filter menus. */
listingsRouter.get('/facets', async (req, res) => {
  const user = await viewer(req);
  const from = `FROM listings l JOIN users o ON o.id = l.owner_id WHERE ${visibleTo(user)}`;
  const [categories, cities] = await Promise.all([
    db.query(`SELECT l.category, COUNT(*) AS items, MIN(l.price_per_day) AS from_price ${from} GROUP BY l.category`),
    db.query(`SELECT l.city, COUNT(*) AS items ${from} GROUP BY l.city ORDER BY items DESC, l.city`),
  ]);
  res.json({ categories: categories.rows, cities: cities.rows });
});

/** Cards for a list of ids, used by compare. */
listingsRouter.get('/batch', async (req, res) => {
  const user = await viewer(req);
  const ids = String(req.query.ids ?? '').split(',').map(Number).filter((id) => Number.isInteger(id) && id > 0 && id < 2 ** 31).slice(0, 20);
  const { rows } = await db.query(`SELECT ${CARD}, l.included FROM ${CARD_FROM} WHERE l.id = ANY($1) AND ${visibleTo(user)}`, [ids]);
  res.json({ listings: rows });
});

listingsRouter.get('/mine', requireAuth, async (req, res) => {
  const { rows } = await db.query(
    `SELECT ${CARD}, l.description, l.included,
       (SELECT COUNT(*) FROM bookings b WHERE b.listing_id = l.id AND b.status = 'completed') AS times_rented
     FROM ${CARD_FROM} WHERE l.owner_id = $1 AND l.status <> 'archived' ORDER BY l.created_at DESC, l.id DESC`,
    [req.user.id],
  );
  res.json({ listings: rows });
});

const idParam = z.coerce.number().int().positive().max(2 ** 31 - 1);

listingsRouter.get('/:id', async (req, res) => {
  const user = await viewer(req);
  const id = idParam.safeParse(req.params.id).data ?? 0;
  await releaseExpiredHolds();
  const { rows } = await db.query<Listing & { category: string }>(
    `SELECT ${CARD}, l.description, l.included, o.created_at AS owner_since,
       (SELECT COUNT(*) FROM bookings b WHERE b.listing_id = l.id AND b.status = 'completed') AS times_rented
     FROM ${CARD_FROM} WHERE l.id = $1 AND (${visibleTo(user)} OR l.owner_id = $2)`,
    [id, user?.id ?? 0],
  );
  const listing = rows[0];
  if (!listing) throw new HttpError(404, 'This item is not available any more.');
  const [booked, reviews, similar] = await Promise.all([
    db.query(
      `SELECT start_date AS start, end_date AS end FROM bookings
       WHERE listing_id = $1 AND status IN ('held', 'requested', 'accepted', 'active') AND end_date >= $2 ORDER BY start_date`,
      [id, today()],
    ),
    db.query(
      `SELECT v.id, v.rating, v.body, v.created_at, a.name AS author FROM reviews v JOIN users a ON a.id = v.author_id
       WHERE v.listing_id = $1 AND (v.seeded OR NOT a.is_demo OR $2) ORDER BY v.created_at DESC LIMIT 20`,
      [id, user?.is_demo ?? false],
    ),
    db.query(
      `SELECT ${CARD} FROM ${CARD_FROM} WHERE l.id <> $1 AND ${visibleTo(user)} AND (l.category = $2 OR l.city = $3)
       ORDER BY (l.category = $2) DESC, COALESCE(r.reviews, 0) DESC, l.id LIMIT 4`,
      [id, listing.category, listing.city],
    ),
  ]);
  res.json({ listing, booked: booked.rows, reviews: reviews.rows, similar: similar.rows });
});

const listingBody = z.object({
  title: z.string().trim().min(5, 'Write a title of at least 5 characters.').max(80),
  category: z.enum(CATEGORIES, 'Choose a category.'),
  description: z.string().trim().min(20, 'Describe the item in at least 20 characters.').max(2000),
  condition: z.enum(['new', 'excellent', 'good']),
  price_per_day: z.int('Enter the daily rent in whole rupees.').min(10, 'The daily rent must be at least ₹10.').max(100_000),
  deposit: z.int('Enter the deposit in whole rupees.').min(0).max(200_000),
  retail_price: z.int('Enter what it costs to buy.').min(100, 'Enter what it costs to buy.').max(5_000_000),
  min_days: z.int().min(1).max(30),
  max_days: z.int().min(1).max(90),
  instant_book: z.boolean(),
  city: z.string().trim().min(2, 'Enter a city.').max(60),
  area: z.string().trim().min(2, 'Enter an area.').max(60),
  lat: z.number().min(6).max(38),
  lng: z.number().min(68).max(98),
  photos: z.array(z.string().regex(/^\/api\/images\/[0-9a-f-]{36}$/, 'Upload the photo again.')).min(1, 'Add at least one photo.').max(6),
  included: z.array(z.string().trim().min(1).max(60)).max(10),
}).refine((l) => l.max_days >= l.min_days, { path: ['max_days'], message: 'The longest rental must not be shorter than the shortest.' });

async function checkPhotos(photos: string[], user: User) {
  const ids = [...new Set(photos.map((url) => url.split('/').pop()))];
  const { rows } = await db.query<{ n: number }>('SELECT COUNT(*) AS n FROM images WHERE owner_id = $1 AND id = ANY($2::uuid[])', [user.id, ids]);
  if (rows[0]!.n !== ids.length) throw new HttpError(400, 'Upload the photos again.');
}
const values = (b: z.infer<typeof listingBody>) => [
  b.title, b.category, b.description, b.condition, b.price_per_day, b.deposit, b.retail_price, b.min_days, b.max_days,
  b.instant_book, b.city, b.area, b.lat, b.lng, JSON.stringify(b.photos), JSON.stringify(b.included),
];

listingsRouter.post('/', requireAuth, writeLimiter, async (req, res) => {
  const body = listingBody.parse(req.body);
  await checkPhotos(body.photos, req.user);
  const { rows } = await db.query(
    `INSERT INTO listings (title, category, description, condition, price_per_day, deposit, retail_price, min_days, max_days,
       instant_book, city, area, lat, lng, photos, included, owner_id)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17) RETURNING id, status`,
    [...values(body), req.user.id],
  );
  res.status(201).json(rows[0]);
});

async function ownListing(id: unknown, user: User) {
  const { rows } = await db.query<Listing>('SELECT * FROM listings WHERE id = $1 AND owner_id = $2', [idParam.safeParse(id).data ?? 0, user.id]);
  if (!rows[0]) throw new HttpError(404, 'This listing does not exist.');
  // Everyone can log in as the demo owner, so the public showcase items stay as they are
  if (rows[0].seed_key) throw new HttpError(403, 'Showcase items cannot be changed. Add your own item to try this.');
  return rows[0];
}

/** An edited listing goes back to review, so nobody can get approval first and change the photos later. */
listingsRouter.put('/:id', requireAuth, writeLimiter, async (req, res) => {
  const listing = await ownListing(req.params.id, req.user);
  const body = listingBody.parse(req.body);
  await checkPhotos(body.photos, req.user);
  await db.query(
    `UPDATE listings SET title=$1, category=$2, description=$3, condition=$4, price_per_day=$5, deposit=$6, retail_price=$7,
       min_days=$8, max_days=$9, instant_book=$10, city=$11, area=$12, lat=$13, lng=$14, photos=$15, included=$16, status='review'
     WHERE id = $17`,
    [...values(body), listing.id],
  );
  res.json({ id: listing.id, status: 'review' });
});

listingsRouter.post('/:id/status', requireAuth, writeLimiter, async (req, res) => {
  const { status } = z.object({ status: z.enum(['live', 'paused', 'archived']) }).parse(req.body);
  const listing = await ownListing(req.params.id, req.user);
  const allowed = { live: ['paused'], paused: ['live'], archived: ['live', 'paused', 'review', 'rejected'] }[status];
  if (!allowed.includes(listing.status)) throw new HttpError(409, 'This listing cannot be changed that way right now.');
  if (status === 'archived') {
    const { rows } = await db.query(`SELECT 1 FROM bookings WHERE listing_id = $1 AND status IN ('held','requested','accepted','active','disputed') LIMIT 1`, [listing.id]);
    if (rows[0]) throw new HttpError(409, 'Finish the open bookings of this item before you remove it.');
  }
  await db.query('UPDATE listings SET status = $2 WHERE id = $1', [listing.id, status]);
  res.json({ id: listing.id, status });
});
