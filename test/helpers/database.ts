import { randomBytes } from 'node:crypto';
import pg from 'pg';
import { inject } from 'vitest';
import { createPool } from '../../src/db/pool.js';
import { databaseUrl } from '../../src/db/url.js';

export { MIGRATIONS } from './migrations.js';

export interface TestDatabase {
  url: string;
  pool: pg.Pool;
  drop(): Promise<void>;
}

async function admin(sql: string): Promise<void> {
  const client = new pg.Client({ connectionString: databaseUrl() });
  await client.connect();
  try {
    await client.query(sql);
  } finally {
    await client.end();
  }
}

/** A new, empty database of its own, so that test files can run side by side. */
export function createEmptyDatabase(): Promise<TestDatabase> {
  return create('');
}

/** A new database with every migration applied: a copy of the one that `require-database.ts` prepared. */
export function createTestDatabase(): Promise<TestDatabase> {
  return create(` TEMPLATE ${inject('templateDatabase')}`);
}

async function create(from: string): Promise<TestDatabase> {
  const name = `order_desk_test_${randomBytes(6).toString('hex')}`;
  await admin(`CREATE DATABASE ${name}${from}`);
  const url = new URL(databaseUrl());
  url.pathname = `/${name}`;
  const pool = createPool(url.href);
  return {
    url: url.href,
    pool,
    async drop() {
      await pool.end();
      await admin(`DROP DATABASE ${name} WITH (FORCE)`);
    },
  };
}
