import express, { Router } from 'express';
import { z } from 'zod';
import { db } from '../db.ts';
import { requireAuth } from '../middleware/auth.ts';
import { HttpError } from '../middleware/errors.ts';
import { uploadLimiter } from '../middleware/limits.ts';

export const imagesRouter = Router();
const MAX_PER_USER = 60;

/** Reads the real file type from the first bytes. The name and the header sent by a browser can be faked. */
export function imageType(bytes: Buffer) {
  if (bytes.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))) return 'image/jpeg';
  if (bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png';
  if (bytes.subarray(0, 4).toString('latin1') === 'RIFF' && bytes.subarray(8, 12).toString('latin1') === 'WEBP') return 'image/webp';
  return null;
}

imagesRouter.post('/', requireAuth, uploadLimiter, express.raw({ type: 'image/*', limit: '800kb' }), async (req, res) => {
  const mime = Buffer.isBuffer(req.body) ? imageType(req.body) : null;
  if (!mime) throw new HttpError(400, 'Upload a JPG, PNG or WebP photo.');
  const { rows } = await db.query<{ id: string }>(
    `INSERT INTO images (owner_id, mime, bytes)
     SELECT $1, $2, $3 WHERE (SELECT COUNT(*) FROM images WHERE owner_id = $1) < ${MAX_PER_USER} RETURNING id`,
    [req.user.id, mime, req.body],
  );
  if (!rows[0]) throw new HttpError(409, `You can store up to ${MAX_PER_USER} photos.`);
  res.status(201).json({ url: `/api/images/${rows[0].id}` });
});

imagesRouter.get('/:id', async (req, res) => {
  const id = z.uuid().safeParse(req.params.id);
  const { rows } = await db.query<{ mime: string; bytes: Uint8Array }>('SELECT mime, bytes FROM images WHERE id = $1', [id.data ?? null]);
  if (!rows[0]) throw new HttpError(404, 'This photo does not exist.');
  // A photo never changes after upload, so browsers may keep it for a year
  res.set({ 'Content-Type': rows[0].mime, 'Cache-Control': 'public, max-age=31536000, immutable' }).send(Buffer.from(rows[0].bytes));
});
