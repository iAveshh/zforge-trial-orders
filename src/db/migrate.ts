import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type pg from 'pg';

const FILE_NAME = /^(\d{3})_[A-Za-z0-9_-]+\.sql$/;
// Any number will do; it only has to be the same for every process that migrates.
const LOCK = 7_316_204;

interface Migration {
  number: number;
  name: string;
  sql: string;
  checksum: string;
}

/** The migration files of a folder in number order. Throws on a bad name or a repeated number. */
function readMigrations(folder: string): Migration[] {
  const byNumber = new Map<number, Migration>();
  for (const name of readdirSync(folder).sort()) {
    const digits = FILE_NAME.exec(name)?.[1];
    if (digits === undefined) throw new Error(`Migration file name must look like NNN_name.sql: ${name}`);
    const other = byNumber.get(Number(digits));
    if (other) throw new Error(`Two migrations have the number ${digits}: ${other.name} and ${name}`);
    const sql = readFileSync(join(folder, name), 'utf8');
    const checksum = createHash('sha256').update(sql).digest('hex');
    byNumber.set(Number(digits), { number: Number(digits), name, sql, checksum });
  }
  return [...byNumber.values()].sort((a, b) => a.number - b.number);
}

/** Compares the folder with what already ran and returns the migrations still to run. */
function pending(files: Migration[], applied: { number: number; name: string; checksum: string }[]): Migration[] {
  for (const done of applied) {
    const file = files.find((candidate) => candidate.name === done.name);
    if (!file) throw new Error(`Applied migration ${done.name} is missing`);
    if (file.checksum !== done.checksum) throw new Error(`Migration ${done.name} was changed after it ran`);
  }
  const newest = Math.max(0, ...applied.map((done) => done.number));
  const todo = files.filter((file) => !applied.some((done) => done.name === file.name));
  const late = todo.find((file) => file.number <= newest);
  if (late) throw new Error(`Migration ${late.name} is numbered before one that already ran`);
  return todo;
}

async function apply(client: pg.PoolClient, migration: Migration): Promise<void> {
  try {
    await client.query('BEGIN');
    await client.query(migration.sql);
    await client.query('INSERT INTO schema_migrations (number, name, checksum) VALUES ($1, $2, $3)', [
      migration.number,
      migration.name,
      migration.checksum,
    ]);
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw new Error(`Migration ${migration.name} failed: ${(error as Error).message}`, { cause: error });
  }
}

/** Applies the migrations not yet applied and returns their names. */
export async function migrate(pool: pg.Pool, folder: string): Promise<string[]> {
  const files = readMigrations(folder);
  const client = await pool.connect();
  try {
    // Two processes that start together take turns.
    await client.query('SELECT pg_advisory_lock($1)', [LOCK]);
    try {
      await client.query(
        `CREATE TABLE IF NOT EXISTS schema_migrations (
           number integer PRIMARY KEY,
           name text NOT NULL,
           checksum text NOT NULL,
           applied_at timestamptz NOT NULL DEFAULT now()
         )`,
      );
      const applied = await client.query('SELECT number, name, checksum FROM schema_migrations');
      const todo = pending(files, applied.rows);
      for (const migration of todo) await apply(client, migration);
      return todo.map((migration) => migration.name);
    } finally {
      await client.query('SELECT pg_advisory_unlock($1)', [LOCK]);
    }
  } finally {
    client.release();
  }
}
