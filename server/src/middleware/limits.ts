import type { Request } from 'express';
import { ipKeyGenerator, rateLimit } from 'express-rate-limit';

const limiter = (limit: number, minutes: number, error: string, key: (req: Request) => string) =>
  rateLimit({
    windowMs: minutes * 60 * 1000,
    limit,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: { error },
    keyGenerator: key,
    skip: () => process.env.NODE_ENV === 'test',
  });

// The website's proxy can make many visitors share one address, so limits also use the account where there is one
const ip = (req: Request) => ipKeyGenerator(req.ip ?? '');
const ipAndEmail = (req: Request) => `${ip(req)}|${String(req.body?.email ?? '').toLowerCase()}`;
const account = (req: Request) => `user:${req.user.id}`;

export const loginLimiter = limiter(15, 15, 'Too many login attempts. Try again in 15 minutes.', ipAndEmail);
export const signupLimiter = limiter(60, 15, 'Too many new accounts right now. Try again in 15 minutes.', ip);
/** Use after requireAuth. */
export const writeLimiter = limiter(120, 5, 'You are doing that too fast. Try again in a few minutes.', account);
export const uploadLimiter = limiter(30, 10, 'Too many uploads. Try again in 10 minutes.', account);
