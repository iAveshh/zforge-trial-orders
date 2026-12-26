// Imports a customer list in CSV. Run `npm run build` first. Safe to run twice.
import { fileURLToPath } from 'node:url';
import { runImport } from '../dist/customers/import.js';
import { migrate } from '../dist/db/migrate.js';
import { createPool } from '../dist/db/pool.js';
import { databaseUrl } from '../dist/db/url.js';

const pool = createPool(databaseUrl());
try {
  await migrate(pool, fileURLToPath(new URL('../db/migrations', import.meta.url)));
  process.exitCode = await runImport(pool, process.argv.slice(2), { out: console.log, err: console.error });
} finally {
  await pool.end();
}
