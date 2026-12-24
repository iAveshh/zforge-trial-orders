// Adds made-up products, customers and orders. Run `npm run build` first. Safe to run twice.
import { fileURLToPath } from 'node:url';
import { migrate } from '../dist/db/migrate.js';
import { createPool } from '../dist/db/pool.js';
import { databaseUrl } from '../dist/db/url.js';
import { seed } from '../dist/seed.js';

const pool = createPool(databaseUrl());
try {
  await migrate(pool, fileURLToPath(new URL('../db/migrations', import.meta.url)));
  await seed(pool);
  console.log('seeded');
} finally {
  await pool.end();
}
