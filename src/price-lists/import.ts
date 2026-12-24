import type pg from 'pg';
import { inTransaction } from '../db/pool.js';
import { invalid, notFound } from '../http/errors.js';
import type { Fields } from '../http/input.js';
import { isForeignKeyViolation, PRICE_UPSERT_SQL, requirePriceList } from './store.js';

export interface ImportRow {
  line: number;
  code: string;
  priceCents: number;
}

export interface ImportError {
  line: number;
  reason: string;
}

export interface ParsedImport {
  rows: ImportRow[];
  errors: ImportError[];
}

const HEADER = 'code,price';
const MAX_CODE_LENGTH = 40;
const MAX_PRICE_CENTS = 10_000_000;
const MAX_CSV_LENGTH = 100_000;

type LineResult = { code: string; priceCents: number } | { reason: string };

/** Reads one data line: a code (quoted or not), a comma, and a price with no spaces around it. */
function parseLine(content: string): LineResult {
  if (content.trim() === '') return { reason: 'empty line' };

  let code: string;
  let rest: string;
  if (content.startsWith('"')) {
    let value = '';
    let index = 1;
    let closed = false;
    while (index < content.length) {
      const character = content[index]!;
      if (character === '"') {
        if (content[index + 1] === '"') {
          value += '"';
          index += 2;
          continue;
        }
        closed = true;
        index += 1;
        break;
      }
      value += character;
      index += 1;
    }
    if (!closed) return { reason: 'unclosed quote' };
    if (content[index] !== ',') return { reason: 'quote not followed by a comma' };
    code = value;
    rest = content.slice(index + 1);
  } else {
    const comma = content.indexOf(',');
    if (comma === -1) return { reason: 'wrong field count' };
    code = content.slice(0, comma);
    if (code.includes('"')) return { reason: 'quote inside an unquoted code' };
    rest = content.slice(comma + 1);
  }

  if (rest.includes(',')) return { reason: 'wrong field count' };
  if (rest.includes('"')) return { reason: 'quote in the price' };

  const key = code.trim();
  if (key === '') return { reason: 'the code is empty' };
  if (key.includes('\u0000')) return { reason: 'a character that is not allowed' };
  if (key.length > MAX_CODE_LENGTH) return { reason: `code longer than ${MAX_CODE_LENGTH} characters` };

  const match = /^(\d{1,8})(?:\.(\d{1,2}))?$/.exec(rest);
  if (!match) return { reason: 'wrong price' };
  const priceCents = Number(match[1]) * 100 + Number((match[2] ?? '').padEnd(2, '0'));
  if (priceCents > MAX_PRICE_CENTS) return { reason: 'price above 100000.00' };
  return { code: key, priceCents };
}

/**
 * Parses the text of an import file. Every bad line is reported with its line number;
 * the first line must be the header. Line numbers count from the header as line 1.
 * No code or price of the file is copied into a reason.
 */
export function parseImportCsv(text: string): ParsedImport {
  const body = text.startsWith('\uFEFF') ? text.slice(1) : text;
  const lines = body.split('\n');
  if (lines.length > 1 && lines[lines.length - 1] === '') lines.pop();

  const rows: ImportRow[] = [];
  const errors: ImportError[] = [];
  const seen = new Set<string>();
  lines.forEach((raw, index) => {
    const line = index + 1;
    const content = raw.endsWith('\r') ? raw.slice(0, -1) : raw;
    if (line === 1) {
      if (content.trim() !== HEADER) errors.push({ line, reason: 'the first line must be code,price' });
      return;
    }
    const parsed = parseLine(content);
    if ('reason' in parsed) {
      errors.push({ line, reason: parsed.reason });
      return;
    }
    if (seen.has(parsed.code)) {
      errors.push({ line, reason: 'code repeated in the file' });
      return;
    }
    seen.add(parsed.code);
    rows.push({ line, code: parsed.code, priceCents: parsed.priceCents });
  });
  return { rows, errors };
}

/** The text of the import, which must be a string of at most 100,000 characters. It is not trimmed. */
export function readImportCsv(fields: Fields): string {
  const value = fields.csv;
  if (typeof value !== 'string') throw invalid('CSV must be text');
  if (value.length > MAX_CSV_LENGTH) throw invalid(`CSV is too long (at most ${MAX_CSV_LENGTH} characters)`);
  return value;
}

/**
 * Sets the prices of a list from the file. Every check runs before the first write: a bad line
 * (of any kind, including an unknown code) saves nothing and the answer names the lowest bad line.
 * The writes run in one transaction.
 */
export async function importPrices(pool: pg.Pool, listId: number, csv: string): Promise<{ imported: number }> {
  await requirePriceList(pool, listId);
  const parsed = parseImportCsv(csv);
  const codes = parsed.rows.map((row) => row.code);
  const found = codes.length
    ? ((await pool.query('SELECT id, code FROM products WHERE code = ANY($1::text[])', [codes])).rows as {
        id: number;
        code: string;
      }[])
    : [];
  const productIds = new Map(found.map((product) => [product.code, product.id]));

  const problems: ImportError[] = [...parsed.errors];
  const rows: { productId: number; priceCents: number }[] = [];
  for (const row of parsed.rows) {
    const productId = productIds.get(row.code);
    if (productId === undefined) problems.push({ line: row.line, reason: 'unknown code' });
    else rows.push({ productId, priceCents: row.priceCents });
  }
  if (problems.length > 0) {
    const first = problems.reduce((lowest, problem) => (problem.line < lowest.line ? problem : lowest));
    throw invalid(`Line ${first.line}: ${first.reason}`);
  }

  await inTransaction(pool, async (client) => {
    for (const row of rows) {
      try {
        await client.query(PRICE_UPSERT_SQL, [listId, row.productId, row.priceCents]);
      } catch (error) {
        if (isForeignKeyViolation(error)) throw notFound('Price list or product');
        throw error;
      }
    }
  });
  return { imported: rows.length };
}
