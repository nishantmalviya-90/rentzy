import type { Server as HttpServer } from 'node:http';
import { Server } from 'socket.io';
import { config } from './config.ts';
import { db } from './db.ts';
import { userFromToken } from './middleware/auth.ts';
import type { User } from './types.ts';

let io: Server | undefined;

export function startRealtime(server: HttpServer) {
  io = new Server(server, { cors: config.clientOrigin ? { origin: config.clientOrigin } : undefined });

  // Each connection shows a one-minute pass from GET /api/auth/socket-pass
  io.use(async (socket, next) => {
    try {
      const user = await userFromToken(String(socket.handshake.auth.pass ?? ''), 'socket');
      if (!user) return next(new Error('unauthorized'));
      socket.data.user = user;
      next();
    } catch (err) {
      next(err as Error);
    }
  });

  io.on('connection', (socket) => {
    const { id, name } = socket.data.user as User;
    socket.join(`user:${id}`);

    let lastTyping = 0;
    socket.on('typing', async (conversationId: unknown) => {
      if (!Number.isInteger(conversationId) || Date.now() - lastTyping < 1000) return;
      lastTyping = Date.now();
      try {
        // Only the two people in a chat may see or cause its typing notice
        const { rows } = await db.query<{ renter_id: number; owner_id: number }>(
          `SELECT c.renter_id, l.owner_id FROM conversations c JOIN listings l ON l.id = c.listing_id
           WHERE c.id = $1 AND $2 IN (c.renter_id, l.owner_id)`,
          [conversationId, id],
        );
        if (!rows[0]) return;
        const other = rows[0].renter_id === id ? rows[0].owner_id : rows[0].renter_id;
        io?.to(`user:${other}`).emit('typing', { conversationId, name: name.split(' ')[0] });
      } catch (err) {
        console.error('Typing notice failed:', err);
      }
    });
  });
}

/** Tells a person's open screens which data is out of date. They then load it through the normal, checked API. */
export function tellChanged(userIds: number[], topics: string[]) {
  for (const id of new Set(userIds)) io?.to(`user:${id}`).emit('changed', topics);
}

/** Saves a notification and shows it at once if the person is online. */
export async function notify(userId: number, text: string, link: string) {
  await db.query('INSERT INTO notifications (user_id, text, link) VALUES ($1, $2, $3)', [userId, text, link]);
  io?.to(`user:${userId}`).emit('notification', { text, link });
}
