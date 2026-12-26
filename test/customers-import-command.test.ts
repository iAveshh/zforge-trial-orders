import { spawnSync } from 'node:child_process';
import { cpSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createEmptyDatabase, type TestDatabase } from './helpers/database.js';

const root = fileURLToPath(new URL('..', import.meta.url));

let build: string;
let db: TestDatabase;
beforeAll(async () => {
  // A build of its own, so that the test does not depend on dist/ being there or current.
  build = mkdtempSync(join(tmpdir(), 'order-desk-'));
  const tsc = join(root, 'node_modules/typescript/bin/tsc');
  const result = spawnSync(process.execPath, [tsc, '-p', 'tsconfig.build.json', '--outDir', join(build, 'dist')], {
    cwd: root,
    encoding: 'utf8',
  });
  expect(result.status, result.stdout).toBe(0);
  for (const name of ['db', 'scripts', 'test-data', 'package.json']) {
    cpSync(join(root, name), join(build, name), { recursive: true });
  }
  symlinkSync(join(root, 'node_modules'), join(build, 'node_modules'), 'junction');
  db = await createEmptyDatabase();
});
afterAll(async () => {
  await db?.drop();
  rmSync(build, { recursive: true, force: true });
});

const run = (file: string) =>
  spawnSync(process.execPath, ['scripts/import-customers.mjs', file], {
    cwd: build,
    env: { ...process.env, DATABASE_URL: db.url },
    encoding: 'utf8',
    timeout: 15_000,
  });

describe('node scripts/import-customers.mjs', () => {
  it('imports the sample file into an empty database, and adds nobody the second time', () => {
    const first = run('test-data/customers-sample.csv');
    expect(first.status, first.stderr).toBe(0);
    expect(first.stdout.trimEnd().split('\n').at(-1)).toBe('Added 6, skipped 3.');
    const second = run('test-data/customers-sample.csv');
    expect(second.status, second.stderr).toBe(0);
    expect(second.stdout.trimEnd().split('\n').at(-1)).toBe('Added 0, skipped 9.');
  });

  const header = 'name,email,addressLine1,addressLine2,city,postcode,country\n';
  const count = async () => (await db.pool.query('SELECT count(*) FROM customers')).rows[0].count;

  it.each([
    ['not UTF-8', Buffer.from([0xfc, 0x0a]), 'The file is not UTF-8'],
    [
      'broken quoting after a good row',
      Buffer.from(`${header}New,new@example.com,1 Road,,Town,T1,Land\n"open,b\n`),
      'Line 3: a quoted field is not closed',
    ],
  ])('adds nobody and exits with a non-zero code for a file with %s', async (_what, bytes, message) => {
    const before = await count();
    writeFileSync(join(build, 'bad.csv'), bytes);
    const result = run('bad.csv');
    expect(result.status).toBe(1);
    expect(result.stderr).toContain(message);
    expect(await count()).toBe(before);
  });
});
