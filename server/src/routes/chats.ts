import { Router } from 'express';
import { z } from 'zod';
import { db } from '../db.ts';
import { requireAuth } from '../middleware/auth.ts';
import { HttpError } from '../middleware/errors.ts';
import { writeLimiter } from '../middleware/limits.ts';
import { notify, tellChanged } from '../realtime.ts';
import { isAutopilot, visibleTo } from '../services/listings.ts';
import type { User } from '../types.ts';

export const chatsRouter = Router();
chatsRouter.use(requireAuth);

const FROM = `conversations c JOIN listings l ON l.id = c.listing_id JOIN users o ON o.id = l.owner_id JOIN users r ON r.id = c.renter_id`;
// As with bookings, the open demo owner account never sees messages from real people
const MINE = `(c.renter_id = $1 OR (l.owner_id = $1 AND r.is_demo = o.is_demo))`;
const idParam = z.coerce.number().int().positive().max(2 ** 31 - 1);

chatsRouter.get('/', async (req, res) => {
  const { rows } = await db.query(
    `SELECT c.id, c.listing_id, l.title, l.photos, l.category, c.updated_at,
       CASE WHEN c.renter_id = $1 THEN o.name ELSE r.name END AS other_name,
       (SELECT body FROM messages m WHERE m.conversation_id = c.id ORDER BY m.id DESC LIMIT 1) AS last_message,
       (SELECT COUNT(*) FROM messages m WHERE m.conversation_id = c.id AND NOT m.read AND m.sender_id <> $1) AS unread
     FROM ${FROM} WHERE ${MINE} ORDER BY c.updated_at DESC LIMIT 100`,
    [req.user.id],
  );
  res.json({ chats: rows });
});

/** Opens the chat about an item, or starts one. */
chatsRouter.post('/', writeLimiter, async (req, res) => {
  const { listingId } = z.object({ listingId: z.int().positive() }).parse(req.body);
  const { rows } = await db.query<{ owner_id: number; is_demo: boolean }>(
    `SELECT l.owner_id, o.is_demo FROM listings l JOIN users o ON o.id = l.owner_id WHERE l.id = $1 AND ${visibleTo(req.user)}`, [listingId]);
  if (!rows[0]) throw new HttpError(404, 'This item is not available any more.');
  if (rows[0].owner_id === req.user.id) throw new HttpError(409, 'This is your own item.');
  if (req.user.is_demo && !rows[0].is_demo) throw new HttpError(403, 'Demo accounts can only write to showcase owners.');
  const chat = await db.query<{ id: number }>(
    `INSERT INTO conversations (listing_id, renter_id) VALUES ($1, $2)
     ON CONFLICT (listing_id, renter_id) DO UPDATE SET listing_id = EXCLUDED.listing_id RETURNING id`,
    [listingId, req.user.id],
  );
  res.json({ id: chat.rows[0]!.id });
});

async function openChat(id: unknown, user: User) {
  const { rows } = await db.query(
    `SELECT c.id, c.listing_id, c.renter_id, l.owner_id, l.title, l.photos, l.category, l.price_per_day, r.is_demo AS renter_is_demo,
       o.is_demo AS owner_is_demo, o.email AS owner_email, o.name AS owner_name, r.name AS renter_name
     FROM ${FROM} WHERE c.id = $2 AND ${MINE}`,
    [user.id, idParam.safeParse(id).data ?? 0],
  );
  if (!rows[0]) throw new HttpError(404, 'This chat does not exist.');
  return rows[0];
}

chatsRouter.get('/:id', async (req, res) => {
  const chat = await openChat(req.params.id, req.user);
  const read = await db.query('UPDATE messages SET read = true WHERE conversation_id = $1 AND sender_id <> $2 AND NOT read RETURNING id', [chat.id, req.user.id]);
  if (read.rows.length) tellChanged([req.user.id], ['chats']);
  const { rows } = await db.query(
    `SELECT * FROM (SELECT id, sender_id, body, created_at FROM messages WHERE conversation_id = $1 ORDER BY id DESC LIMIT 200) m ORDER BY id`, [chat.id]);
  const { id, listing_id, title, photos, category, price_per_day, renter_id, owner_name, renter_name } = chat;
  res.json({ chat: { id, listing_id, title, photos, category, price_per_day, other_name: renter_id === req.user.id ? owner_name : renter_name }, messages: rows });
});

const AUTO_REPLY = 'Thanks for your message. This is a showcase item, so this reply is automatic. Pick your dates on the item page and the booking is accepted at once.';

chatsRouter.post('/:id/messages', writeLimiter, async (req, res) => {
  const { body } = z.object({ body: z.string().trim().min(1, 'Write a message.').max(1000) }).parse(req.body);
  const chat = await openChat(req.params.id, req.user);
  const other = chat.renter_id === req.user.id ? chat.owner_id : chat.renter_id;
  const add = (sender: number, text: string) =>
    db.query('INSERT INTO messages (conversation_id, sender_id, body) VALUES ($1, $2, $3)', [chat.id, sender, text]);

  await add(req.user.id, body);
  await db.query('UPDATE conversations SET updated_at = now() WHERE id = $1', [chat.id]);
  if (isAutopilot(chat as any, chat.renter_is_demo)) {
    const { rows } = await db.query('SELECT 1 FROM messages WHERE conversation_id = $1 AND sender_id = $2 LIMIT 1', [chat.id, other]);
    if (!rows[0]) await add(other, AUTO_REPLY);
  } else {
    await notify(other, `${req.user.name.split(' ')[0]} wrote about ${chat.title}`, `/messages/${chat.id}`);
  }
  tellChanged([req.user.id, other], ['chats']);
  res.status(201).json({ ok: true });
});
