import { readFile } from 'node:fs/promises';
import type pg from 'pg';
import { inTransaction } from '../db/pool.js';
import { AppError } from '../http/errors.js';
import { addCustomer, readCustomer, type NewCustomer } from './store.js';

const HEADER = 'name,email,addressLine1,addressLine2,city,postcode,country';

/** A file that cannot be imported at all. The message never repeats text of the file. */
export class ImportFileError extends Error {}

export interface CsvRow {
  /** The physical line on which the row starts; the header is line 1. */
  line: number;
  fields: string[];
}

function rowsOf(text: string): CsvRow[] {
  const rows: CsvRow[] = [];
  let index = 0;
  let line = 2;
  const lineEnd = () => (text[index] === '\n' ? 1 : text.startsWith('\r\n', index) ? 2 : 0);
  while (index < text.length) {
    const empty = lineEnd();
    if (empty) {
      index += empty;
      line += 1;
      continue;
    }
    const start = line;
    const fields: string[] = [];
    for (;;) {
      let value = '';
      if (text[index] === '"') {
        index += 1;
        for (;;) {
          const character = text[index];
          if (character === undefined) throw new ImportFileError(`Line ${start}: a quoted field is not closed`);
          if (character === '"') {
            if (text[index + 1] !== '"') break;
            index += 1;
          }
          if (character === '\n') line += 1;
          value += character;
          index += 1;
        }
        index += 1;
        if (index < text.length && text[index] !== ',' && !lineEnd()) {
          throw new ImportFileError(`Line ${start}: a quoted field is followed by other text`);
        }
      } else {
        while (index < text.length && text[index] !== ',' && !lineEnd()) value += text[index++];
      }
      fields.push(value);
      if (text[index] !== ',') break;
      index += 1;
    }
    index += lineEnd();
    line += 1;
    rows.push({ line: start, fields });
  }
  return rows;
}

/** The rows below the header of a UTF-8 customer list. */
export function readCustomerCsv(bytes: Uint8Array): CsvRow[] {
  let text: string;
  try {
    // The decoder drops a byte order mark.
    text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    throw new ImportFileError('The file is not UTF-8');
  }
  const end = text.indexOf('\n');
  const header = (end === -1 ? text : text.slice(0, end)).replace(/\r$/, '');
  if (header !== HEADER) throw new ImportFileError(`The first line must be ${HEADER}`);
  return end === -1 ? [] : rowsOf(text.slice(end + 1));
}

export interface SkippedRow {
  line: number;
  reason: string;
}

export interface ImportResult {
  added: number;
  skipped: SkippedRow[];
}

const COLUMNS = HEADER.split(',');

/** The email decides who is the same person. */
const emailKey = (email: string) => email.trim().toLowerCase();

/** The customer of a row, by the rules of the customer form, or why there is none. */
function customerOf(fields: string[]): NewCustomer | string {
  if (fields.length !== COLUMNS.length) return 'wrong number of fields';
  try {
    return readCustomer(Object.fromEntries(COLUMNS.map((column, index) => [column, fields[index]])));
  } catch (error) {
    if (error instanceof AppError) return error.message;
    throw error;
  }
}

/** Adds the new customers of the rows in one transaction. */
export async function importCustomers(pool: pg.Pool, rows: CsvRow[]): Promise<ImportResult> {
  return inTransaction(pool, async (client) => {
    // Other writers of customers wait, so that two imports add nobody twice; reads go on.
    await client.query('LOCK TABLE customers IN SHARE ROW EXCLUSIVE MODE');
    const known = await client.query<{ email: string }>('SELECT email FROM customers');
    const existing = new Set(known.rows.map((customer) => emailKey(customer.email)));
    const claimed = new Map<string, number>();
    const skipped: SkippedRow[] = [];
    for (const { line, fields } of rows) {
      const customer = customerOf(fields);
      if (typeof customer === 'string') {
        skipped.push({ line, reason: customer });
        continue;
      }
      const key = emailKey(customer.email);
      const earlier = claimed.get(key);
      if (existing.has(key)) skipped.push({ line, reason: 'a customer with this email already exists' });
      else if (earlier !== undefined) skipped.push({ line, reason: `same email as line ${earlier}` });
      else {
        await addCustomer(client, customer);
        claimed.set(key, line);
      }
    }
    return { added: claimed.size, skipped };
  });
}

export interface Output {
  out(line: string): void;
  err(line: string): void;
}

/** The command: imports the file named by the only argument and returns the exit code. */
export async function runImport(pool: pg.Pool, args: string[], output: Output): Promise<number> {
  const [file, ...rest] = args;
  if (file === undefined || rest.length > 0) {
    output.err('Usage: node scripts/import-customers.mjs <file.csv>');
    return 1;
  }
  let bytes: Buffer;
  try {
    bytes = await readFile(file);
  } catch (error) {
    output.err(`Cannot read the file (${(error as NodeJS.ErrnoException).code}). Nothing was added.`);
    return 1;
  }
  let rows: CsvRow[];
  try {
    rows = readCustomerCsv(bytes);
  } catch (error) {
    if (!(error instanceof ImportFileError)) throw error;
    output.err(`${error.message}. Nothing was added.`);
    return 1;
  }
  const { added, skipped } = await importCustomers(pool, rows);
  for (const { line, reason } of skipped) output.out(`Line ${line} skipped: ${reason}`);
  output.out(`Added ${added}, skipped ${skipped.length}.`);
  return 0;
}
