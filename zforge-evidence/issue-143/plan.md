# Plan: find a product by its barcode (issue-143)

Spec: `zforge-evidence/issue-143/spec.md`. Tier: medium. No new dependency: `package.json` and `package-lock.json` do not change.

**Commands.** Tests: `bash scripts/test.sh` (type check, vitest, then the invoice service tests; it stops at the first failure). Build: `npm run build`. No other project command is used. The database variables (`ZFORGE_DB_*`) are already set; read nothing by hand and start no service.

Each task writes its test first, sees it fail, implements, sees it pass, and commits. Tasks are done in order; each leaves the tree green.

| Acceptance criterion | Task |
| --- | --- |
| 1 (add with barcode) | 3 |
| 2 (none, null, blank) | 3 |
| 3 (invalid barcode refused) | 1, 3 |
| 4 (taken, also at once) | 2, 3 |
| 5 (form, then scan) | 4, 5 |
| 6 to 9 (scan) | 5 |
| 10 (docs) | 6 |

## Task 1: the EAN-13 check

Files: create `test/barcode.test.ts`, `src/products/barcode.ts`.

1. Test:

```ts
import { describe, expect, it } from 'vitest';
import { isEan13, readBarcode } from '../src/products/barcode.js';

describe('isEan13', () => {
  it.each(['4006381333931', '5901234123457', '9780306406157', '0012345678905', '0000000000000'])('accepts %s', (code) => {
    expect(isEan13(code)).toBe(true);
  });

  it.each([
    '4006381333932',
    '400638133393',
    '40063813339310',
    '400638133393a',
    '4006381 33931',
    '４００６３８１３３３９３１',
    '',
  ])('refuses %j', (code) => {
    expect(isEan13(code)).toBe(false);
  });
});

describe('readBarcode', () => {
  it('trims surrounding spaces and keeps leading zeros', () => {
    expect(readBarcode({ barcode: ' 0012345678905 ' })).toBe('0012345678905');
  });

  it.each([{}, { barcode: null }, { barcode: '' }, { barcode: '   ' }])('gives null for %j', (fields) => {
    expect(readBarcode(fields)).toBeNull();
  });

  it.each([4006381333931, true, '4006381333932', 'abc'])('refuses %j', (barcode) => {
    expect(() => readBarcode({ barcode })).toThrow(expect.objectContaining({ status: 400, code: 'invalid_input' }));
  });
});
```

2. `bash scripts/test.sh`: fails at the type check, `src/products/barcode.js` not found.
3. Implement `src/products/barcode.ts`:

```ts
import { invalid } from '../http/errors.js';
import { readText, type Fields } from '../http/input.js';

/** 13 digits whose sum, weighted 1, 3, 1, 3 and so on (the last digit included), is a multiple of 10. */
export function isEan13(text: string): boolean {
  if (!/^[0-9]{13}$/.test(text)) return false;
  const sum = [...text].reduce((total, digit, index) => total + Number(digit) * (index % 2 === 0 ? 1 : 3), 0);
  return sum % 10 === 0;
}

/** The barcode of a request, trimmed; null when it is missing, null or blank. */
export function readBarcode(fields: Fields): string | null {
  const text = readText(fields, 'barcode', 'Barcode', { optional: true });
  if (!text) return null;
  if (!isEan13(text)) throw invalid('Barcode must be 13 digits with a correct check digit');
  return text;
}
```

4. `bash scripts/test.sh`: passes.
5. Commit: `issue-143: add the EAN-13 barcode check`.

## Task 2: the migration

Files: create `test/product-barcode-migration.test.ts`, `db/migrations/021_product_barcode.sql`.

1. Test (same shape as `test/order-source-migration.test.ts`):

```ts
import { randomBytes } from 'node:crypto';
import { copyFileSync, mkdirSync, readdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { migrate } from '../src/db/migrate.js';
import { createEmptyDatabase, MIGRATIONS, type TestDatabase } from './helpers/database.js';

// Folders for the migration runs live in zforge-work/, which is not committed.
const WORK = fileURLToPath(new URL('../zforge-work/', import.meta.url));

let db: TestDatabase;
let folder: string;

beforeEach(async () => {
  db = await createEmptyDatabase();
  folder = join(WORK, `migration-test-${randomBytes(6).toString('hex')}`);
  mkdirSync(folder, { recursive: true });
});

afterEach(async () => {
  await db.drop();
  rmSync(folder, { recursive: true, force: true });
});

/** Copies the migrations of db/migrations whose number is at most `last` into the test folder. */
function copyUpTo(last: number): void {
  for (const name of readdirSync(MIGRATIONS)) {
    if (Number(name.slice(0, 3)) <= last) copyFileSync(join(MIGRATIONS, name), join(folder, name));
  }
}

const insert = (code: string, barcode: string | null) =>
  db.pool.query(
    `INSERT INTO products (code, name, price_cents, tax_rate, reorder_level, weight_grams, barcode)
     VALUES ($1, 'Item', 1, 0, 0, 0, $2)`,
    [code, barcode],
  );

describe('migration 021 product_barcode', () => {
  it('gives existing products no barcode, and keeps a barcode unique', async () => {
    copyUpTo(20);
    await migrate(db.pool, folder);
    await db.pool.query(
      `INSERT INTO products (code, name, price_cents, tax_rate, reorder_level, weight_grams)
       VALUES ('OLD-1', 'Old', 1, 0, 0, 0)`,
    );

    copyUpTo(21);
    expect(await migrate(db.pool, folder)).toEqual(['021_product_barcode.sql']);
    expect((await db.pool.query('SELECT barcode FROM products')).rows).toEqual([{ barcode: null }]);

    await insert('NONE-2', null);
    await insert('ONE', '4006381333931');
    await expect(insert('TWO', '4006381333931')).rejects.toMatchObject({
      code: '23505',
      constraint: 'products_barcode_key',
    });
  });
});
```

2. `bash scripts/test.sh`: the new test fails (`migrate` returns `[]`, not the 021 file).
3. Implement `db/migrations/021_product_barcode.sql`:

```sql
-- The EAN-13 barcode of a product, as text so that leading zeros stay. Existing products have none.
ALTER TABLE products ADD COLUMN barcode text CONSTRAINT products_barcode_key UNIQUE;
```

4. `bash scripts/test.sh`: passes.
5. Commit: `issue-143: add the product barcode column`.

## Task 3: add a product with a barcode (API)

Files: create `test/product-barcode.test.ts`; change `src/products/store.ts`, `test/low-stock.test.ts`.

1. Test `test/product-barcode.test.ts`:

```ts
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { startApp, type TestApp } from './helpers/app.js';
import { WIDGET } from './helpers/fixtures.js';

let app: TestApp;
beforeAll(async () => {
  app = await startApp();
});
afterAll(async () => {
  await app.stop();
});

const add = (code: string, extra: Record<string, unknown> = {}) => app.post('/api/products', { ...WIDGET, code, ...extra });
const listed = async () => (await app.get('/api/products')).json.products as { code: string; barcode: string | null }[];

describe('adding a product with a barcode', () => {
  it('answers and lists the barcode, trimmed, with its leading zeros', async () => {
    const created = await add('BC-1', { barcode: ' 0012345678905 ' });
    expect(created.status).toBe(201);
    expect(created.json.barcode).toBe('0012345678905');
    expect(await listed()).toContainEqual(created.json);
  });

  it('adds several products with no, a null or a blank barcode', async () => {
    for (const [code, extra] of [
      ['NO-1', {}],
      ['NO-2', {}],
      ['NO-3', { barcode: null }],
      ['NO-4', { barcode: '' }],
      ['NO-5', { barcode: '   ' }],
    ] as const) {
      const created = await add(code, extra);
      expect(created.status, code).toBe(201);
      expect(created.json.barcode, code).toBeNull();
    }
  });

  it.each(['4006381333932', '400638133393', '40063813339310', '400638133393a', 4006381333931])(
    'refuses the barcode %j and adds nothing',
    async (barcode) => {
      const before = (await listed()).length;
      const response = await add('BAD-1', { barcode });
      expect(response.status).toBe(400);
      expect(response.json.error.code).toBe('invalid_input');
      expect(await listed()).toHaveLength(before);
    },
  );

  it('refuses a barcode that is taken and adds nothing', async () => {
    expect((await add('TK-1', { barcode: '5901234123457' })).status).toBe(201);
    const before = (await listed()).length;
    const response = await add('TK-2', { barcode: '5901234123457' });
    expect(response.status).toBe(409);
    expect(response.json.error.code).toBe('barcode_taken');
    expect(await listed()).toHaveLength(before);
  });

  it('still answers code_taken for a taken code, also when the barcode is taken too', async () => {
    expect((await add('CT-1', { barcode: '9780306406157' })).status).toBe(201);
    for (const barcode of ['9780306406157', '0000000000000']) {
      const response = await add('CT-1', { barcode });
      expect(response.status).toBe(409);
      expect(response.json.error.code).toBe('code_taken');
    }
  });

  it('lets only one of several requests at once have a barcode', async () => {
    const answers = await Promise.all([1, 2, 3, 4, 5].map((n) => add(`RACE-${n}`, { barcode: '4006381333931' })));
    expect(answers.map((answer) => answer.status).sort()).toEqual([201, 409, 409, 409, 409]);
    for (const answer of answers.filter((a) => a.status === 409)) expect(answer.json.error.code).toBe('barcode_taken');
    expect((await listed()).filter((product) => product.code.startsWith('RACE-'))).toHaveLength(1);
  });
});
```

In `test/low-stock.test.ts`, add `'barcode'` to the list of expected product keys (about line 114), since every product answer now has it.

2. `bash scripts/test.sh`: fails (`barcode` is `undefined` in the answers).
3. Implement in `src/products/store.ts`:
   - Import: `import { readBarcode } from './barcode.js';`
   - `NewProduct` gets `barcode?: string | null;` (optional, so `src/seed.ts` and existing tests that build a `NewProduct` still type check). `Product` becomes:

```ts
export interface Product extends NewProduct {
  id: number;
  barcode: string | null;
}
```

   - Add `barcode` to `COLUMNS` (`SELECT id, code, name, barcode, ...`).
   - `readProduct` returns also `barcode: readBarcode(fields),`.
   - Add below `isForeignKeyViolation`:

```ts
function isBarcodeTaken(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    Reflect.get(error, 'code') === '23505' &&
    Reflect.get(error, 'constraint') === 'products_barcode_key'
  );
}
```

   - In `addProduct`, insert the column and map the violation after the transaction has rolled back. Keep the transaction body as it is, apart from the insert:

```ts
/** Adds a product. Its stock is counted in Main; a product whose code or barcode is taken adds nothing. */
export async function addProduct(pool: pg.Pool, product: NewProduct): Promise<Product> {
  try {
    return await inTransaction(pool, async (client) => {
      const inserted = await client.query(
        `INSERT INTO products (code, name, price_cents, tax_rate, reorder_level, weight_grams, barcode)
         VALUES ($1, $2, $3, $4, $5, $6, $7) ON CONFLICT (code) DO NOTHING RETURNING id`,
        [
          product.code,
          product.name,
          product.priceCents,
          product.taxRate,
          product.reorderLevel,
          product.weightGrams,
          product.barcode ?? null,
        ],
      );
      if (!inserted.rows[0]) throw conflict('code_taken', `Another product has the code ${product.code}`);
      const productId: number = inserted.rows[0].id;

      const main = await client.query(`SELECT id FROM warehouses WHERE lower(name) = 'main'`);
      if (!main.rows[0]) throw new Error('There is no warehouse named Main');
      await client.query('INSERT INTO product_stock (product_id, warehouse_id, quantity) VALUES ($1, $2, $3)', [
        productId,
        main.rows[0].id,
        product.stock,
      ]);
      // Read after the Main row exists, so the answer shows the stock that was entered.
      return (await client.query(`SELECT ${COLUMNS} FROM products WHERE id = $1`, [productId])).rows[0];
    });
  } catch (error) {
    if (isBarcodeTaken(error)) throw conflict('barcode_taken', `Another product has the barcode ${product.barcode}`);
    throw error;
  }
}
```

4. `bash scripts/test.sh`: passes. `npm run build`: passes.
5. Commit: `issue-143: take a barcode when a product is added`.

## Task 4: the barcode field of the product form

Files: change `test/product-barcode.test.ts`, `src/products/routes.ts`.

1. Test, added to `test/product-barcode.test.ts`:

```ts
const FORM = { name: 'Gadget', price: '1.00', taxRate: '20', stock: '1', reorderLevel: '0', weightGrams: '0' };

describe('the product form', () => {
  it('has an optional barcode field', async () => {
    expect((await app.get('/products')).text).toContain('<label>Barcode <input name="barcode" inputmode="numeric" /></label>');
  });

  it('adds a product with a barcode, and one with the field left blank', async () => {
    expect((await app.form('/products', { ...FORM, code: 'F-1', barcode: '2000000000008' })).status).toBe(303);
    expect((await app.form('/products', { ...FORM, code: 'F-2', barcode: '' })).status).toBe(303);
    const products = await listed();
    expect(products.find((p) => p.code === 'F-1')?.barcode).toBe('2000000000008');
    expect(products.find((p) => p.code === 'F-2')?.barcode).toBeNull();
  });
});
```

(`2000000000008`: 2 + 8 = 10, a valid EAN-13.)

2. `bash scripts/test.sh`: the field test fails. The adding test passes already, because `fromForm` hands every field to `readProduct`.
3. Implement in `productsPage` of `src/products/routes.ts`, after the Code label:

```html
<label>Barcode <input name="barcode" inputmode="numeric" /></label>
```

No `required` and no `maxlength` (the server trims spaces; a `maxlength` of 13 would cut a pasted value with a leading space). The products table does not change.

4. `bash scripts/test.sh`: passes.
5. Commit: `issue-143: add the barcode field to the product form`.

## Task 5: the scan route

Files: change `test/product-barcode.test.ts`, `src/products/store.ts`, `src/products/routes.ts`.

1. Test, added to `test/product-barcode.test.ts` (imports: `createAccount`, `createSession` from `../src/accounts/store.js`, `hashPassword` from `../src/accounts/passwords.js`, `send` from `./helpers/access.js`, and `CUSTOMER` with `WIDGET` from `./helpers/fixtures.js`). These tests use the products added by the tests above:

```ts
const scan = (body: unknown) => app.post('/api/products/scan', body);

describe('POST /api/products/scan', () => {
  it('answers the product with the barcode, in the shape of the other product answers', async () => {
    const expected = (await listed()).find((p) => p.barcode === '4006381333931');
    const response = await scan({ barcode: ' 4006381333931 ' });
    expect(response.status).toBe(200);
    expect(response.json).toEqual(expected);
  });

  it('finds a product that was added through the form', async () => {
    const response = await scan({ barcode: '2000000000008' });
    expect(response.status).toBe(200);
    expect(response.json.code).toBe('F-1');
  });

  it('answers not_found for a valid barcode no product has', async () => {
    const response = await scan({ barcode: '1000000000009' });
    expect(response.status).toBe(404);
    expect(response.json.error.code).toBe('not_found');
  });

  it.each([{}, { barcode: null }, { barcode: '  ' }, { barcode: '4006381333932' }, { barcode: 4006381333931 }])(
    'refuses %j',
    async (body) => {
      const response = await scan(body);
      expect(response.status).toBe(400);
      expect(response.json.error.code).toBe('invalid_input');
    },
  );

  it('is refused for a customer account', async () => {
    const customer = (await app.post('/api/customers', CUSTOMER)).json;
    const id = await createAccount(app.db.pool, 'scan@example.com', await hashPassword('secret'), 'customer', customer.id);
    const token = await createSession(app.db.pool, id);
    const response = await send(app, 'POST', '/api/products/scan', token, { barcode: '4006381333931' });
    expect(response.status).toBe(403);
    expect(response.json.error.code).toBe('not_allowed');
  });
});
```

(`1000000000009`: 1 + 9 = 10, a valid EAN-13.)

2. `bash scripts/test.sh`: the scan tests fail with 404 for the unknown route (the customer test passes already).
3. Implement.
   In `src/products/store.ts`, after `listProducts`:

```ts
/** The product with the barcode. */
export async function findByBarcode(pool: pg.Pool, barcode: string): Promise<Product> {
  const result = await pool.query(`SELECT ${COLUMNS} FROM products WHERE barcode = $1`, [barcode]);
  if (!result.rows[0]) throw notFound('Product');
  return result.rows[0];
}
```

   In `src/products/routes.ts`, import `findByBarcode` from `./store.js` and `readBarcode` from `./barcode.js`, and add after the `POST /api/products` route (no `customerAllowed`, so a customer gets 403):

```ts
  {
    method: 'POST',
    path: '/api/products/scan',
    handle: async ({ pool, fields }) => {
      const barcode = readBarcode(fields);
      if (barcode === null) throw invalid('Barcode is required');
      return { json: await findByBarcode(pool, barcode) };
    },
  },
```

4. `bash scripts/test.sh`: passes (the access tests enumerate the route list and cover the new route too). `npm run build`: passes.
5. Commit: `issue-143: find a product by its barcode`.

## Task 6: the API document

Files: change `test/docs.test.ts`, `docs/api.md`.

1. Test, added to `test/docs.test.ts`:

```ts
describe('documentation of the barcodes', () => {
  it('describes the field, the scan route and the new error code', () => {
    expect(API).toContain('"barcode": "4006381333931"');
    expect(API).toContain('`POST /api/products/scan`');
    expect(API).toContain('`barcode_taken`');
  });
});
```

2. `bash scripts/test.sh`: the new test fails.
3. Implement in `docs/api.md`:
   - Section "Products": add `"barcode": "4006381333931"` to the example body (after `"name"`, with the commas right), and after the example these paragraphs:

     > `barcode` is optional: the EAN-13 barcode of the product, as text of 13 digits whose sum, weighted 1, 3, 1, 3 and so on (the last digit included), is a multiple of 10. Surrounding spaces are trimmed. A missing, `null` or blank value adds the product with no barcode; any other value that is not a valid EAN-13, a JSON number included, is `invalid_input`. A barcode another product has is `barcode_taken` and nothing is added. Every product answer has `barcode`, which is text or `null`. A barcode cannot be set on a product that already exists.
     >
     > `POST /api/products/scan` finds a product by its barcode. The body is `{ "barcode": "4006381333931" }` and the answer is 200 with the product, in the same shape as the other product answers. A valid barcode that no product has is `not_found`; a missing, blank or wrong one is `invalid_input`. A customer account may not call it.

   - Error table: add this row after `code_taken`:

```
| `barcode_taken` | 409 | Another product already has the barcode. Nothing is added. | `POST /api/products` |
```

   - Error table: add `POST /api/products/scan` to the call lists of `invalid_input`, `too_large`, `foreign_origin` and `internal_error`, and `POST /api/products/scan` (product) to that of `not_found`.

4. `bash scripts/test.sh`: passes. `npm run build`: passes.
5. Commit: `issue-143: document barcodes in the API document`.
