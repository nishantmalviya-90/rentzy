import bcrypt from 'bcryptjs';
import { randomBytes } from 'node:crypto';
import { CATALOG, PEOPLE, type Person, PLACES } from './catalog.ts';
import { config } from './config.ts';
import { db, type Queryable } from './db.ts';
import { DEMO_EMAILS } from './services/listings.ts';
import { addDays, cancelRefund, daysBetween, rentFor, settle, today } from './services/pricing.ts';
import { newGatewayRef } from './services/test-gateway.ts';
import type { BookingStatus } from './types.ts';

/** Your own admin account, made from ADMIN_EMAIL and ADMIN_PASSWORD. */
export async function createAdmin() {
  if (!config.adminEmail || !config.adminPassword) return;
  const hash = await bcrypt.hash(config.adminPassword, 10);
  await db.query(
    `INSERT INTO users (name, email, password_hash, role) VALUES ('Admin', $1, $2, 'admin')
     ON CONFLICT (email) DO UPDATE SET role = 'admin', password_hash = EXCLUDED.password_hash`,
    [config.adminEmail, hash],
  );
}

const demoEmail = (key: Person) => `${key}@demo.rentzy`;

/** Adds the sample people, items and reviews, or updates them when catalog.ts has changed. */
export async function seedCatalog() {
  // Nobody can log in to these with a password. Only the demo buttons open them.
  const locked = await bcrypt.hash(randomBytes(24).toString('hex'), 10);
  await db.transaction(async (tx) => {
    const ids = new Map<string, number>();
    for (const [i, person] of PEOPLE.entries()) {
      const { rows } = await tx.query<{ id: number }>(
        `INSERT INTO users (name, email, password_hash, city, is_demo, created_at) VALUES ($1, $2, $3, $4, true, now() - make_interval(days => $5))
         ON CONFLICT (email) DO UPDATE SET name = EXCLUDED.name, city = EXCLUDED.city RETURNING id`,
        [person.name, demoEmail(person.key), locked, person.city, 400 - i * 45],
      );
      ids.set(person.key, rows[0]!.id);
    }
    await tx.query(
      `INSERT INTO users (name, email, password_hash, role, is_demo) VALUES ('Demo Admin', $1, $2, 'admin', true) ON CONFLICT (email) DO NOTHING`,
      [DEMO_EMAILS.admin, locked],
    );

    for (const [i, item] of CATALOG.entries()) {
      const place = PLACES[item.place];
      const photos = Array.from({ length: item.photos ?? 1 }, (_, n) => `/photos/${item.key}-${n + 1}.webp`);
      const { rows } = await tx.query<{ id: number }>(
        `INSERT INTO listings (seed_key, owner_id, title, category, description, condition, price_per_day, deposit, retail_price, min_days,
           instant_book, city, area, lat, lng, photos, included, status, created_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,'live', now() - make_interval(days => $18))
         ON CONFLICT (seed_key) DO UPDATE SET owner_id=$2, title=$3, category=$4, description=$5, condition=$6, price_per_day=$7, deposit=$8,
           retail_price=$9, min_days=$10, instant_book=$11, city=$12, area=$13, lat=$14, lng=$15, photos=$16, included=$17
         RETURNING id`,
        [item.key, ids.get(item.owner), item.title, item.category, item.description, item.condition, item.price, item.deposit, item.retail,
          item.min ?? 1, item.instant ?? false, place.city, place.area, place.lat + (i % 3) * 0.004, place.lng + (i % 4) * 0.004,
          JSON.stringify(photos), JSON.stringify(item.included), 200 - i * 5],
      );
      const listingId = rows[0]!.id;
      await tx.query('DELETE FROM reviews WHERE listing_id = $1 AND seeded', [listingId]);
      const writers = PEOPLE.filter((p) => p.key !== item.owner);
      for (const [n, [rating, body]] of item.reviews.entries()) {
        await tx.query(
          `INSERT INTO reviews (listing_id, author_id, rating, body, seeded, created_at) VALUES ($1, $2, $3, $4, true, now() - make_interval(days => $5))`,
          [listingId, ids.get(writers[(i + n) % writers.length]!.key), rating, body, 12 + n * 23 + (i % 7)],
        );
      }
    }
  });
}

interface Sample {
  item: string;
  renter: Person;
  /** Days from today to the first day. Negative is in the past. */
  from: number;
  days: number;
  status: BookingStatus;
  damage?: [amount: number, note: string];
}

const SAMPLES: Sample[] = [
  // Past months, so the charts have something to show
  { item: 'mirrorless-camera', renter: 'ananya', from: -160, days: 4, status: 'completed' },
  { item: 'party-speaker', renter: 'vikram', from: -150, days: 2, status: 'completed' },
  { item: 'camping-tent', renter: 'ananya', from: -128, days: 5, status: 'completed' },
  { item: 'mirrorless-camera', renter: 'meera', from: -122, days: 7, status: 'completed' },
  { item: 'gaming-console', renter: 'ananya', from: -118, days: 3, status: 'completed' },
  { item: 'city-bicycle', renter: 'zoya', from: -96, days: 8, status: 'completed' },
  { item: 'party-speaker', renter: 'ananya', from: -92, days: 3, status: 'completed' },
  { item: 'silk-saree', renter: 'riya', from: -90, days: 3, status: 'completed' },
  { item: 'camcorder', renter: 'dev', from: -84, days: 6, status: 'completed' },
  { item: 'acoustic-guitar', renter: 'ananya', from: -75, days: 30, status: 'completed' },
  { item: 'camera-drone', renter: 'vikram', from: -64, days: 2, status: 'completed' },
  { item: 'mirrorless-camera', renter: 'riya', from: -60, days: 5, status: 'completed' },
  { item: 'projector', renter: 'riya', from: -48, days: 2, status: 'completed' },
  { item: 'party-speaker', renter: 'zoya', from: -40, days: 4, status: 'completed' },
  { item: 'evening-gown', renter: 'ananya', from: -33, days: 4, status: 'completed' },
  { item: 'camping-tent', renter: 'vikram', from: -30, days: 3, status: 'cancelled' },
  { item: 'mirrorless-camera', renter: 'ananya', from: -24, days: 6, status: 'completed' },
  { item: 'camcorder', renter: 'ananya', from: -14, days: 5, status: 'completed' },
  // Riya's bookings, one in each stage
  { item: 'camping-tent', renter: 'riya', from: -9, days: 3, status: 'completed' },
  { item: 'party-speaker', renter: 'riya', from: -6, days: 2, status: 'disputed', damage: [900, 'The front grille has a dent that was not there at the handover.'] },
  { item: 'acoustic-guitar', renter: 'riya', from: -3, days: 10, status: 'active' },
  { item: 'classic-motorcycle', renter: 'riya', from: 6, days: 3, status: 'accepted' },
  { item: 'mirrorless-camera', renter: 'riya', from: 4, days: 4, status: 'requested' },
  { item: 'formal-suit', renter: 'riya', from: -20, days: 2, status: 'rejected' },
  // Waiting for Aarav
  { item: 'mirrorless-camera', renter: 'ananya', from: 12, days: 3, status: 'requested' },
  { item: 'city-bicycle', renter: 'ananya', from: 0, days: 4, status: 'accepted' },
];

const STEPS: Record<string, BookingStatus[]> = {
  requested: ['requested'], accepted: ['requested', 'accepted'], active: ['requested', 'accepted', 'active'],
  completed: ['requested', 'accepted', 'active', 'completed'], disputed: ['requested', 'accepted', 'active', 'disputed'],
  rejected: ['requested', 'rejected'], cancelled: ['requested', 'cancelled'],
};

async function addSample(tx: Queryable, s: Sample) {
  const { rows: items } = await tx.query<{ id: number; price_per_day: number; deposit: number }>('SELECT id, price_per_day, deposit FROM listings WHERE seed_key = $1', [s.item]);
  const { rows: people } = await tx.query<{ id: number }>('SELECT id FROM users WHERE email = $1', [demoEmail(s.renter)]);
  const item = items[0]!;
  const start = addDays(today(), s.from);
  const end = addDays(start, s.days - 1);
  // A real visitor may already have these dates. Their booking stays and the sample is left out.
  const { rows: clash } = await tx.query(
    `SELECT 1 FROM bookings WHERE listing_id = $1 AND status IN ('held','requested','accepted','active') AND daterange(start_date, end_date, '[]') && daterange($2::date, $3::date, '[]')`,
    [item.id, start, end]);
  if (clash[0]) return;

  const { rent } = rentFor(item.price_per_day, daysBetween(start, end));
  const paid = { rent, discount: 0, delivery_fee: 0, deposit: item.deposit };
  const money = s.status === 'completed' ? settle(paid, 0) : s.status === 'rejected' || s.status === 'cancelled' ? cancelRefund(paid, false) : { refund: 0, ownerPayout: 0 };
  const bookedOn = addDays(s.from < 0 ? start : today(), -2);
  const { rows: orders } = await tx.query<{ id: number }>(
    `INSERT INTO orders (renter_id, status, phone, total, gateway_ref, payment_id, created_at, paid_at) VALUES ($1, 'paid', '9000000000', $2, $3, $4, $5, $5) RETURNING id`,
    [people[0]!.id, rent + item.deposit, newGatewayRef(), `pay_test_${randomBytes(8).toString('hex')}`, bookedOn]);
  const { rows: bookings } = await tx.query<{ id: number }>(
    `INSERT INTO bookings (order_id, listing_id, start_date, end_date, price_per_day, rent, deposit, status, refund, owner_payout, damage_amount, damage_note, created_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) RETURNING id`,
    [orders[0]!.id, item.id, start, end, item.price_per_day, rent, item.deposit, s.status, money.refund, money.ownerPayout, s.damage?.[0] ?? 0, s.damage?.[1] ?? '', bookedOn]);
  for (const status of STEPS[s.status]!) {
    const at = status === 'requested' ? bookedOn : status === 'active' ? start : status === 'completed' || status === 'disputed' ? end : addDays(bookedOn, 1);
    await tx.query('INSERT INTO booking_events (booking_id, status, note, created_at) VALUES ($1, $2, $3, $4)',
      [bookings[0]!.id, status, status === 'requested' ? 'Payment received' : status === 'disputed' ? s.damage?.[1] ?? '' : '', at]);
  }
}

/** Once a day the demo accounts go back to a fresh start. Real accounts are never touched. */
export async function refreshDemo(force = false) {
  const { rows } = await db.query(`SELECT 1 FROM settings WHERE key = 'demo_reset' AND value::timestamptz > now() - interval '24 hours'`);
  if (rows[0] && !force) return;
  await db.transaction(async (tx) => {
    const demo = '(SELECT id FROM users WHERE is_demo)';
    await tx.query(`DELETE FROM orders WHERE renter_id IN ${demo}`); // bookings, their events and reviews go with them
    await tx.query(`DELETE FROM conversations WHERE renter_id IN ${demo}`);
    await tx.query(`DELETE FROM notifications WHERE user_id IN ${demo}`);
    await tx.query(`DELETE FROM favorites WHERE user_id IN ${demo}`);
    await tx.query(`DELETE FROM listings WHERE seed_key IS NULL AND owner_id IN ${demo}`);
    await tx.query(`DELETE FROM images WHERE owner_id IN ${demo}`);
    await tx.query('DELETE FROM coupons WHERE demo_only');
    await tx.query('UPDATE users SET suspended = false WHERE is_demo');

    await tx.query(`INSERT INTO coupons (code, percent, max_discount, min_rent) VALUES ('WELCOME10', 10, 500, 0), ('LONGTRIP', 15, 1500, 5000) ON CONFLICT DO NOTHING`);
    for (const sample of SAMPLES) await addSample(tx, sample);

    const userId = async (key: Person) => (await tx.query<{ id: number }>('SELECT id FROM users WHERE email = $1', [demoEmail(key)])).rows[0]!.id;
    const [riya, aarav] = [await userId('riya'), await userId('aarav')];
    await tx.query(`INSERT INTO favorites (user_id, listing_id) SELECT $1, id FROM listings WHERE seed_key IN ('camera-drone', 'evening-gown', 'handheld-console')`, [riya]);
    const { rows: chat } = await tx.query<{ id: number }>(
      `INSERT INTO conversations (listing_id, renter_id) SELECT id, $1 FROM listings WHERE seed_key = 'mirrorless-camera' RETURNING id`, [riya]);
    const talk: [number, string][] = [
      [riya, 'Hi Aarav, is the zoom lens good enough for a wedding hall at night?'],
      [aarav, 'Yes, it handles low light well. I can also lend you a small tripod for free.'],
      [riya, 'Perfect, I have sent the booking request.'],
    ];
    for (const [sender, body] of talk) await tx.query('INSERT INTO messages (conversation_id, sender_id, body, read) VALUES ($1, $2, $3, $4)', [chat[0]!.id, sender, body, sender === aarav]);
    await tx.query(
      `INSERT INTO notifications (user_id, text, link) SELECT $1, 'New booking request: ' || l.title, '/bookings/' || b.id
       FROM bookings b JOIN orders o ON o.id = b.order_id JOIN listings l ON l.id = b.listing_id
       WHERE b.status = 'requested' AND l.owner_id = $1 AND o.renter_id IN ${demo} ORDER BY b.id`, [aarav]);
    await tx.query(
      `INSERT INTO settings (key, value) VALUES ('demo_reset', now()::text) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`);
  });
}
