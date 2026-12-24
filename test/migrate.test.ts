import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { migrate } from '../src/db/migrate.js';
import { createEmptyDatabase, type TestDatabase } from './helpers/database.js';

let db: TestDatabase;
let folder: string;

beforeEach(async () => {
  db = await createEmptyDatabase();
  folder = mkdtempSync(join(tmpdir(), 'migrations-'));
});

afterEach(async () => {
  await db.drop();
  rmSync(folder, { recursive: true, force: true });
});

const write = (name: string, sql: string) => writeFileSync(join(folder, name), sql);
const tables = async () =>
  (await db.pool.query("SELECT tablename FROM pg_tables WHERE schemaname = 'public' ORDER BY tablename")).rows.map(
    (row) => row.tablename as string,
  );

describe('migrate', () => {
  it('runs new migrations in number order, once', async () => {
    write('002_second.sql', 'ALTER TABLE a ADD COLUMN extra text;');
    write('001_first.sql', 'CREATE TABLE a (id int);');
    expect(await migrate(db.pool, folder)).toEqual(['001_first.sql', '002_second.sql']);
    expect(await migrate(db.pool, folder)).toEqual([]);
    expect(await tables()).toEqual(['a', 'schema_migrations']);
  });

  it('runs each migration in its own transaction', async () => {
    write('001_first.sql', 'CREATE TABLE a (id int);');
    write('002_broken.sql', 'CREATE TABLE b (id int); SELECT nothing;');
    await expect(migrate(db.pool, folder)).rejects.toThrow(/002_broken\.sql/);
    expect(await tables()).toEqual(['a', 'schema_migrations']);
  });

  it('refuses a migration that was changed after it ran', async () => {
    write('001_first.sql', 'CREATE TABLE a (id int);');
    await migrate(db.pool, folder);
    write('001_first.sql', 'CREATE TABLE a (id bigint);');
    await expect(migrate(db.pool, folder)).rejects.toThrow(/001_first\.sql was changed/);
  });

  it('refuses two migrations with the same number', async () => {
    write('001_first.sql', 'CREATE TABLE a (id int);');
    write('001_other.sql', 'CREATE TABLE b (id int);');
    await expect(migrate(db.pool, folder)).rejects.toThrow(/number 001/);
    expect(await tables()).toEqual([]);
  });

  it('refuses an applied migration that was renumbered', async () => {
    write('001_first.sql', 'CREATE TABLE a (id int);');
    await migrate(db.pool, folder);
    rmSync(join(folder, '001_first.sql'));
    write('002_first.sql', 'CREATE TABLE a (id int);');
    await expect(migrate(db.pool, folder)).rejects.toThrow(/001_first\.sql is missing/);
  });

  it('refuses a new migration numbered before one that already ran', async () => {
    write('002_second.sql', 'CREATE TABLE b (id int);');
    await migrate(db.pool, folder);
    write('001_late.sql', 'CREATE TABLE a (id int);');
    await expect(migrate(db.pool, folder)).rejects.toThrow(/001_late\.sql/);
  });

  it('refuses a file name that is not NNN_name.sql', async () => {
    write('1_first.sql', 'CREATE TABLE a (id int);');
    await expect(migrate(db.pool, folder)).rejects.toThrow(/NNN_name\.sql/);
  });

  it('applies each migration once when two processes start together', async () => {
    write('001_first.sql', 'CREATE TABLE a (id int);');
    const results = await Promise.all([migrate(db.pool, folder), migrate(db.pool, folder)]);
    expect(results.flat()).toEqual(['001_first.sql']);
  });
});
