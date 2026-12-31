import { Router } from 'express';
import { z } from 'zod';
import { db } from '../db.ts';
import { requireAuth } from '../middleware/auth.ts';
import { writeLimiter } from '../middleware/limits.ts';
import { CARD, CARD_FROM, visibleTo } from '../services/listings.ts';

export const favoritesRouter = Router();
favoritesRouter.use(requireAuth);

favoritesRouter.get('/', async (req, res) => {
  const { rows } = await db.query(
    `SELECT ${CARD} FROM ${CARD_FROM} JOIN favorites f ON f.listing_id = l.id
     WHERE f.user_id = $1 AND ${visibleTo(req.user)} ORDER BY f.created_at DESC`,
    [req.user.id],
  );
  res.json({ listings: rows });
});

const idParam = z.coerce.number().int().positive().max(2 ** 31 - 1);
favoritesRouter.put('/:id', writeLimiter, async (req, res) => {
  await db.query('INSERT INTO favorites (user_id, listing_id) SELECT $1, id FROM listings WHERE id = $2 ON CONFLICT DO NOTHING', [req.user.id, idParam.parse(req.params.id)]);
  res.status(204).end();
});
favoritesRouter.delete('/:id', writeLimiter, async (req, res) => {
  await db.query('DELETE FROM favorites WHERE user_id = $1 AND listing_id = $2', [req.user.id, idParam.parse(req.params.id)]);
  res.status(204).end();
});
