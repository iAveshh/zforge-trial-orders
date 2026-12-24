import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

// The guard of issue-41: products.stock is kept but no code reads or writes it. The migration that
// backfills it, and the original column definition, are the only files allowed to name it.
const ROOT = fileURLToPath(new URL('..', import.meta.url));
const FOLDERS = ['src', 'db', 'scripts'];
const ALLOWED = new Set(['db/migrations/001_catalogue.sql', 'db/migrations/009_product_stock.sql']);
const STOCK_COLUMN = /products\.stock|UPDATE products SET stock|INSERT INTO products \([^)]*\bstock\b/;

function filesIn(folder: string): string[] {
  return readdirSync(folder).flatMap((name) => {
    const path = join(folder, name);
    return statSync(path).isDirectory() ? filesIn(path) : [path];
  });
}

/** The files under the scanned folders that name products.stock outside the allowed files, with the line. */
function hits(): string[] {
  const found: string[] = [];
  for (const folder of FOLDERS) {
    for (const file of filesIn(join(ROOT, folder))) {
      const name = relative(ROOT, file);
      if (ALLOWED.has(name)) continue;
      readFileSync(file, 'utf8')
        .split('\n')
        .forEach((line, index) => {
          if (STOCK_COLUMN.test(line)) found.push(`${name}:${index + 1}: ${line.trim()}`);
        });
    }
  }
  return found;
}

describe('products.stock is not used', () => {
  it('recognises a write to the column, so the guard below means something', () => {
    expect(STOCK_COLUMN.test('UPDATE products SET stock = stock - $2')).toBe(true);
    expect(STOCK_COLUMN.test('INSERT INTO products (code, stock) VALUES ($1, $2)')).toBe(true);
    expect(STOCK_COLUMN.test('INSERT INTO product_stock (product_id, quantity) VALUES ($1, $2)')).toBe(false);
  });

  it('finds no code that reads or writes products.stock in src, db or scripts', () => {
    expect(hits()).toEqual([]);
  });
});
