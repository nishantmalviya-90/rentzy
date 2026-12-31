import fs from 'node:fs';
import path from 'node:path';
import compression from 'compression';
import cookieParser from 'cookie-parser';
import express from 'express';
import helmet from 'helmet';
import { rootDir } from './config.ts';
import { errorHandler, HttpError } from './middleware/errors.ts';
import { authRouter } from './routes/auth.ts';
import { bookingsRouter } from './routes/bookings.ts';
import { chatsRouter } from './routes/chats.ts';
import { adminRouter, ownerRouter } from './routes/dashboard.ts';
import { favoritesRouter } from './routes/favorites.ts';
import { imagesRouter } from './routes/images.ts';
import { listingsRouter } from './routes/listings.ts';
import { notificationsRouter } from './routes/notifications.ts';
import { ordersRouter } from './routes/orders.ts';

export function createApp() {
  const app = express();
  app.set('trust proxy', 1); // the host's proxy tells us the visitor's address, used by rate limits

  app.use(helmet({
    contentSecurityPolicy: {
      directives: { upgradeInsecureRequests: null, imgSrc: ["'self'", 'data:', 'blob:', 'https://tile.openstreetmap.org'] },
    },
    referrerPolicy: { policy: 'strict-origin-when-cross-origin' }, // the map service asks to see which site uses it
  }));
  app.use(compression());
  app.use(express.json({ limit: '50kb' }));
  app.use(cookieParser());

  // The host calls this every few seconds and restarts the server when it fails. It does not ask the database,
  // so a short database problem cannot cause a restart, and a free database is allowed to sleep.
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.use('/api/auth', authRouter);
  app.use('/api/images', imagesRouter);
  app.use('/api/listings', listingsRouter);
  app.use('/api/favorites', favoritesRouter);
  app.use('/api/orders', ordersRouter);
  app.use('/api/bookings', bookingsRouter);
  app.use('/api/chats', chatsRouter);
  app.use('/api/notifications', notificationsRouter);
  app.use('/api/owner', ownerRouter);
  app.use('/api/admin', adminRouter);
  app.use('/api', () => {
    throw new HttpError(404, 'No such API route.');
  });

  // With Docker, or without a separate static site, this server also sends the built React app
  const clientDist = path.join(rootDir, 'client', 'dist');
  if (fs.existsSync(clientDist)) {
    app.use('/assets', express.static(path.join(clientDist, 'assets'), { immutable: true, maxAge: '1y', fallthrough: false }));
    app.use(express.static(clientDist, { index: false }));
    app.get('/{*path}', (_req, res) => {
      res.set('Cache-Control', 'no-cache').sendFile(path.join(clientDist, 'index.html'));
    });
  }

  app.use(errorHandler);
  return app;
}
