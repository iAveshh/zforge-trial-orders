import { randomBytes } from 'node:crypto';
import pg from 'pg';
import type { TestProject } from 'vitest/node';
import { migrate } from '../../src/db/migrate.js';
import { createPool } from '../../src/db/pool.js';
import { databaseUrl } from '../../src/db/url.js';
import { MIGRATIONS } from './migrations.js';

declare module 'vitest' {
  export interface ProvidedContext {
    /** A database with every migration applied. Each test database is a copy of it. */
    templateDatabase: string;
  }
}

/** Runs the migrations once for the whole run: copying a database is much faster than migrating each one. */
export default async function setup(project: TestProject): Promise<() => Promise<void>> {
  const name = `order_desk_template_${randomBytes(6).toString('hex')}`;
  await admin(`CREATE DATABASE ${name}`);
  const url = new URL(databaseUrl());
  url.pathname = `/${name}`;
  const pool = createPool(url.href);
  try {
    await migrate(pool, MIGRATIONS);
  } finally {
    await pool.end();
  }
  project.provide('templateDatabase', name);
  return () => admin(`DROP DATABASE ${name} WITH (FORCE)`);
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
