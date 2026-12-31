import { createServer } from 'node:http';
import { createApp } from './app.ts';
import { config } from './config.ts';
import { initDb } from './db.ts';
import { startRealtime } from './realtime.ts';
import { createAdmin, refreshDemo, seedCatalog } from './seed.ts';
import { runAutopilot } from './services/bookings.ts';
import { releaseExpiredHolds } from './services/checkout.ts';

await initDb();
await createAdmin();
await seedCatalog();

async function housekeeping() {
  await refreshDemo();
  await releaseExpiredHolds();
  await runAutopilot();
}
await housekeeping();
setInterval(() => housekeeping().catch((err) => console.error('Housekeeping failed:', err)), 60 * 60 * 1000).unref();

const server = createServer(createApp());
// The host's proxy reuses connections. Node closes idle ones after 5 seconds, which can surface as a 502 error.
server.keepAliveTimeout = 120_000;
server.headersTimeout = 125_000;
startRealtime(server);
server.listen(config.port, () => {
  console.log(`API ready on http://localhost:${config.port}`);
  console.log(`Database: ${config.databaseUrl ? 'Postgres' : 'local (server/.data)'}`);
});

// Hosts send SIGTERM before a restart. Finish open requests, then exit.
process.on('SIGTERM', () => {
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 5000).unref();
});
