import { Router } from 'express';
import { db } from '../db.ts';
import { requireAuth } from '../middleware/auth.ts';

export const notificationsRouter = Router();
notificationsRouter.use(requireAuth);

notificationsRouter.get('/', async (req, res) => {
  const [list, unread, chats] = await Promise.all([
    db.query('SELECT id, text, link, read, created_at FROM notifications WHERE user_id = $1 ORDER BY id DESC LIMIT 20', [req.user.id]),
    db.query<{ n: number }>('SELECT COUNT(*) AS n FROM notifications WHERE user_id = $1 AND NOT read', [req.user.id]),
    db.query<{ n: number }>(
      `SELECT COUNT(DISTINCT c.id) AS n FROM messages m JOIN conversations c ON c.id = m.conversation_id JOIN listings l ON l.id = c.listing_id
       JOIN users o ON o.id = l.owner_id JOIN users r ON r.id = c.renter_id
       WHERE NOT m.read AND m.sender_id <> $1 AND (c.renter_id = $1 OR (l.owner_id = $1 AND r.is_demo = o.is_demo))`, [req.user.id]),
  ]);
  res.json({ notifications: list.rows, unread: unread.rows[0]!.n, unreadChats: chats.rows[0]!.n });
});

notificationsRouter.post('/read', async (req, res) => {
  await db.query('UPDATE notifications SET read = true WHERE user_id = $1 AND NOT read', [req.user.id]);
  res.status(204).end();
});
