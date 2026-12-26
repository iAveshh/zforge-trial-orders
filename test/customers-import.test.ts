import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { importCustomers, readCustomerCsv, runImport } from '../src/customers/import.js';
import { listCustomers } from '../src/customers/store.js';
import { createTestDatabase, type TestDatabase } from './helpers/database.js';

const HEADER = 'name,email,addressLine1,addressLine2,city,postcode,country';
const read = (text: string) => readCustomerCsv(Buffer.from(text));
const sample = () => readCustomerCsv(readFileSync(new URL('../test-data/customers-sample.csv', import.meta.url)));
const row = (name: string, email: string) => `${name},${email},1 Road,,Town,T1,Land`;
const list = (...rows: string[]) => read([HEADER, ...rows].join('\n'));

let db: TestDatabase;
beforeAll(async () => {
  db = await createTestDatabase();
});
beforeEach(async () => {
  await db.pool.query('DELETE FROM customers');
});
afterAll(async () => {
  await db.drop();
});

const names = async () => (await listCustomers(db.pool)).map((customer) => customer.name).sort();

describe('reading a customer list', () => {
  it('numbers rows by the physical line on which they start and ignores empty lines', () => {
    expect(read(`${HEADER}\na,b\n\n"x\ny",z\nlast,\n`)).toEqual([
      { line: 2, fields: ['a', 'b'] },
      { line: 4, fields: ['x\ny', 'z'] },
      { line: 6, fields: ['last', ''] },
    ]);
  });

  it('reads quoted commas and doubled quotes, a byte order mark, CRLF and no final line end', () => {
    expect(read(`\uFEFF${HEADER}\r\n"Barton, Hill & Sons","The ""Nail"" Shop",Müller,12" pipe\r\n\r\na,"b"`)).toEqual([
      { line: 2, fields: ['Barton, Hill & Sons', 'The "Nail" Shop', 'Müller', '12" pipe'] },
      { line: 4, fields: ['a', 'b'] },
    ]);
  });

  it('accepts a file with the header only', () => {
    expect(read(HEADER)).toEqual([]);
  });

  it.each([
    ['', 'The first line must be'],
    ['name,email\na,b\n', 'The first line must be'],
    [`${HEADER}\n"open,b\n`, 'Line 2: a quoted field is not closed'],
    [`${HEADER}\na\n"a"b,c\n`, 'Line 3: a quoted field is followed by other text'],
  ])('refuses %j', (text, message) => {
    expect(() => read(text)).toThrow(message);
  });

  it('refuses bytes that are not UTF-8', () => {
    const bytes = Buffer.concat([Buffer.from(`${HEADER}\n`), Buffer.from([0x4d, 0xfc, 0x0a])]);
    expect(() => readCustomerCsv(bytes)).toThrow('The file is not UTF-8');
  });
});

describe('importing customers', () => {
  it('adds the good rows of the sample file and skips lines 6, 7 and 9', async () => {
    const result = await importCustomers(db.pool, sample());
    expect(result).toEqual({
      added: 6,
      skipped: [
        { line: 6, reason: 'Name is required' },
        { line: 7, reason: 'Email must be an address such as name@example.com' },
        { line: 9, reason: 'same email as line 2' },
      ],
    });
    const stored = await listCustomers(db.pool);
    expect(stored.map((customer) => customer.name).sort()).toEqual([
      'Barton, Hill & Sons',
      'Müller Eisenwaren',
      'Old Forge Supplies',
      'Ridgeway Fencing',
      'Seaview Tools',
      'The "Nail" Shop',
    ]);
    expect(stored.find((customer) => customer.name === 'Müller Eisenwaren')?.addressLine1).toBe('Hauptstraße 5');
  });

  it('adds nobody the second time', async () => {
    await importCustomers(db.pool, sample());
    const again = await importCustomers(db.pool, sample());
    expect(again.added).toBe(0);
    expect(again.skipped.map((skipped) => skipped.line)).toEqual([2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(await names()).toHaveLength(6);
  });

  it('compares emails without regard to case, and a skipped row does not claim its email', async () => {
    await importCustomers(db.pool, list(row('Known', 'Known@Example.com')));
    const result = await importCustomers(
      db.pool,
      list(row('Again', 'known@example.COM'), row('', 'new@example.com'), row('First', 'New@example.com'), row('Second', 'new@EXAMPLE.com')),
    );
    expect(result).toEqual({
      added: 1,
      skipped: [
        { line: 2, reason: 'a customer with this email already exists' },
        { line: 3, reason: 'Name is required' },
        { line: 5, reason: 'same email as line 4' },
      ],
    });
    expect((await listCustomers(db.pool)).map((customer) => customer.email).sort()).toEqual(['Known@Example.com', 'New@example.com']);
  });

  it('skips a row that breaks a rule of the form or has a wrong number of fields, and adds the rest', async () => {
    const result = await importCustomers(
      db.pool,
      list(
        `Long,long@example.com,1 Road,,Town,${'1'.repeat(21)},Land`,
        'Short,short@example.com',
        `${row('Extra', 'extra@example.com')},more`,
        'NoCity,nocity@example.com,1 Road,,,T1,Land',
        row('Good', 'good@example.com'),
      ),
    );
    expect(result).toEqual({
      added: 1,
      skipped: [
        { line: 2, reason: 'Postcode is too long (at most 20 characters)' },
        { line: 3, reason: 'wrong number of fields' },
        { line: 4, reason: 'wrong number of fields' },
        { line: 5, reason: 'City is required' },
      ],
    });
    expect(await names()).toEqual(['Good']);
  });

  it('adds nobody when a write fails part way', async () => {
    await db.pool.query(`ALTER TABLE customers ADD CONSTRAINT no_boom CHECK (name <> 'Boom')`);
    try {
      await expect(importCustomers(db.pool, list(row('First', 'a@example.com'), row('Boom', 'b@example.com')))).rejects.toThrow('no_boom');
      expect(await names()).toEqual([]);
    } finally {
      await db.pool.query('ALTER TABLE customers DROP CONSTRAINT no_boom');
    }
  });

  it('waits for another writer of customers and then sees what it added', async () => {
    const other = await db.pool.connect();
    try {
      await other.query('BEGIN');
      await other.query('LOCK TABLE customers IN SHARE ROW EXCLUSIVE MODE');
      await other.query(
        `INSERT INTO customers (name, email, address_line1, address_line2, city, postcode, country)
         VALUES ('Other', 'same@example.com', '1 Road', '', 'Town', 'T1', 'Land')`,
      );
      const running = importCustomers(db.pool, list(row('Mine', 'same@example.com')));
      // Reads go on; commit only once the import is seen waiting for the table.
      // pg_locks covers every database of the server, and copies of the template share the table's oid.
      const waiting = `SELECT 1 FROM pg_locks WHERE NOT granted AND relation = 'customers'::regclass
        AND database = (SELECT oid FROM pg_database WHERE datname = current_database())`;
      await expect.poll(async () => (await db.pool.query(waiting)).rowCount, { timeout: 10_000 }).toBe(1);
      expect(await names()).toEqual([]);
      await other.query('COMMIT');
      expect((await running).added).toBe(0);
    } finally {
      // Thrown away, so that a failure above cannot leave the table locked.
      other.release(true);
    }
    expect(await names()).toEqual(['Other']);
  });

  it('adds each email once when two imports of the sample run at the same time', async () => {
    const results = await Promise.all([importCustomers(db.pool, sample()), importCustomers(db.pool, sample())]);
    expect(results.map((result) => result.added).sort()).toEqual([0, 6]);
    expect(await names()).toHaveLength(6);
  });
});

describe('the import run', () => {
  const run = async (...args: string[]) => {
    const out: string[] = [];
    const err: string[] = [];
    const code = await runImport(db.pool, args, { out: (line) => out.push(line), err: (line) => err.push(line) });
    return { code, out, err };
  };
  const path = (name: string) => fileURLToPath(new URL(name, import.meta.url));

  it('prints one line for each skipped row and then the totals', async () => {
    expect(await run(path('../test-data/customers-sample.csv'))).toEqual({
      code: 0,
      out: [
        'Line 6 skipped: Name is required',
        'Line 7 skipped: Email must be an address such as name@example.com',
        'Line 9 skipped: same email as line 2',
        'Added 6, skipped 3.',
      ],
      err: [],
    });
  });

  it.each([
    ['no argument', [], 'Usage:'],
    ['two arguments', ['a.csv', 'b.csv'], 'Usage:'],
    ['a missing file', [path('no-such-file.csv')], 'Cannot read the file'],
    ['a folder', [path('.')], 'Cannot read the file'],
    ['a wrong header', [path('../package.json')], 'The first line must be'],
  ])('ends with a message and adds nobody for %s', async (_what, args, message) => {
    const result = await run(...args);
    expect(result.code).toBe(1);
    expect(result.out).toEqual([]);
    expect(result.err.join('\n')).toContain(message);
    expect(await names()).toEqual([]);
  });
});
