import { fileURLToPath } from 'node:url';
import { createApp } from './app.js';
import { ensureFirstAccount } from './accounts/service.js';
import { migrate } from './db/migrate.js';
import { createPool } from './db/pool.js';
import { databaseUrl } from './db/url.js';

const port = Number(process.env.PORT || 3000);
const host = process.env.HOST || '127.0.0.1';

// A hosted copy names its site in the log, now that there are two.
const site = process.env.SITE_NAME;
if (process.env.ZFORGE_ENVIRONMENT && !site) throw new Error('Set SITE_NAME for a hosted copy');

const pool = createPool(databaseUrl());
await migrate(pool, fileURLToPath(new URL('../db/migrations', import.meta.url)));
// A failure here stops startup, as a failed migration does.
await ensureFirstAccount(pool, process.env);

const invoiceServiceUrl = `http://127.0.0.1:${process.env.INVOICE_PORT || 3100}`;
const server = createApp({ pool, invoiceServiceUrl });
server.listen(port, host, () => console.log(`Order desk${site ? ` ${site}` : ''} on http://${host}:${port}`));

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.once(signal, () => {
    server.close(() => void pool.end());
    server.closeIdleConnections();
    // A request that is only partly sent would keep the server open for ever.
    setTimeout(() => server.closeAllConnections(), 5000).unref();
  });
}
