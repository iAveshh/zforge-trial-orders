import { fileURLToPath } from 'node:url';
import { createApp } from './app.js';
import { migrate } from './db/migrate.js';
import { createPool } from './db/pool.js';
import { databaseUrl } from './db/url.js';

const port = Number(process.env.PORT || 3000);
const host = process.env.HOST || '127.0.0.1';

const pool = createPool(databaseUrl());
await migrate(pool, fileURLToPath(new URL('../db/migrations', import.meta.url)));

const server = createApp({ pool });
server.listen(port, host, () => console.log(`Order desk on http://${host}:${port}`));

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.once(signal, () => {
    server.close(() => void pool.end());
    server.closeIdleConnections();
  });
}
