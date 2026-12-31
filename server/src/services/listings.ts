import type { User } from '../types.ts';

export const DEMO_EMAILS = { renter: 'riya@demo.rentzy', owner: 'aarav@demo.rentzy', admin: 'admin@demo.rentzy' } as const;

/**
 * Which listings a visitor may see. Use with "listings l JOIN users o ON o.id = l.owner_id".
 * Anyone can open the demo owner account, so items added there stay inside the demo and never reach the public page.
 */
export const visibleTo = (viewer: User | null) =>
  `(l.status = 'live' AND NOT o.suspended AND (l.seed_key IS NOT NULL OR NOT o.is_demo ${viewer?.is_demo ? 'OR true' : ''}))`;

/** The columns a listing card needs. Ratings skip reviews written from the open demo accounts. */
export const CARD = `
  l.id, l.title, l.category, l.price_per_day, l.deposit, l.retail_price, l.condition, l.city, l.area, l.lat, l.lng,
  l.photos, l.instant_book, l.min_days, l.max_days, l.status, l.owner_id, o.name AS owner_name,
  (l.seed_key IS NOT NULL) AS showcase,
  COALESCE(r.rating, 0)::float AS rating, COALESCE(r.reviews, 0)::int AS reviews`;

export const CARD_FROM = `
  listings l JOIN users o ON o.id = l.owner_id
  LEFT JOIN LATERAL (
    SELECT ROUND(AVG(v.rating), 1) AS rating, COUNT(*) AS reviews
    FROM reviews v JOIN users a ON a.id = v.author_id
    WHERE v.listing_id = l.id AND (v.seeded OR NOT a.is_demo)
  ) r ON true`;

interface Pair {
  owner_is_demo: boolean;
  owner_email: string;
}
/**
 * Showcase items belong to sample owners who cannot answer, so the site answers for them.
 * The one exception: the demo renter and the demo owner can play both sides themselves.
 */
export const isAutopilot = (listing: Pair, renterIsDemo: boolean) =>
  listing.owner_is_demo && !(listing.owner_email === DEMO_EMAILS.owner && renterIsDemo);
