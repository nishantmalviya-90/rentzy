import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { config } from '../config.ts';
import { db } from '../db.ts';
import type { User } from '../types.ts';
import { HttpError } from './errors.ts';

export const COOKIE_NAME = 'session';
const WEEK_MS = 7 * 24 * 60 * 60 * 1000;
type Purpose = 'session' | 'socket';

const signToken = (userId: number, purpose: Purpose, expiresIn: '7d' | '60s') =>
  jwt.sign({ sub: String(userId) }, config.jwtSecret, { expiresIn, audience: purpose });

export function startSession(res: Response, userId: number) {
  res.cookie(COOKIE_NAME, signToken(userId, 'session', '7d'), {
    httpOnly: true, // page scripts cannot read the token, so XSS cannot steal it
    sameSite: 'lax', // other websites cannot send it with their POST requests
    secure: config.isProduction, // HTTPS only on the live site
    maxAge: WEEK_MS,
  });
}

/** The live connection goes straight to the API's own address, where the cookie is not sent. This short pass replaces it. */
export const socketPass = (userId: number) => signToken(userId, 'socket', '60s');

/** Turns a token into the user it belongs to, or null. */
export async function userFromToken(token: string | undefined, purpose: Purpose = 'session'): Promise<User | null> {
  if (!token) return null;
  try {
    const payload = jwt.verify(token, config.jwtSecret, { algorithms: ['HS256'], audience: purpose });
    // Load the user every time, so a suspension works at once and not after the token expires
    const { rows } = await db.query<User>(
      'SELECT id, name, email, role, city, is_demo FROM users WHERE id = $1 AND NOT suspended',
      [Number(payload.sub)],
    );
    return rows[0] ?? null;
  } catch (err) {
    if (err instanceof jwt.JsonWebTokenError) return null;
    throw err;
  }
}

/** For public pages that show a little more to someone who is logged in. */
export const viewer = (req: Request) => userFromToken(req.cookies?.[COOKIE_NAME]);

export async function requireAuth(req: Request, _res: Response, next: NextFunction) {
  const user = await viewer(req);
  if (!user) throw new HttpError(401, 'Log in to continue.');
  req.user = user;
  next();
}

export function requireAdmin(req: Request, _res: Response, next: NextFunction) {
  if (req.user.role !== 'admin') throw new HttpError(403, 'Only an admin can do this.');
  next();
}
