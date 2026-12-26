# Plan: show the number of products (issue-188)

**Goal:** `GET /products` says how many products there are, and with a search, how many were found out of how many.

**Approach:** one paragraph between the search form and the table. The route reads the list first; with a search it then counts the `products` table with a new `countProducts` in the store. No schema, dependency, configuration, API or overview change. No README or `docs/api.md` change (neither describes this page's content).

**Commands:** only `bash scripts/install.sh` (once, before the first test run), `bash scripts/test.sh` (type check, vitest, pytest) and `npm run build`. The database variables `ZFORGE_DB_*` are already set; do not start services.

## Task 1: the count sentence on the products page

**Files**
- Create: `test/products-count.test.ts`
- Modify: `src/products/store.ts` (add `countProducts` directly after `listProducts`)
- Modify: `src/products/routes.ts` (`productsPage` and the `GET /products` handler)

### Step 1: write the failing test

Create `test/products-count.test.ts`. It uses HTTP only, so the type check passes before `countProducts` exists and the failures are real assertions.

```ts
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { startApp, type TestApp } from './helpers/app.js';
import { addProduct, type NewProduct } from '../src/products/store.js';

const product = (code: string, name: string): NewProduct => ({
  code,
  name,
  priceCents: 100,
  taxRate: 2000,
  stock: 1,
  reorderLevel: 0,
  weightGrams: 0,
});

const SIX = [
  product('P-1', 'Hex bolt'),
  product('P-2', 'Long bolt'),
  product('P-3', 'Hex nut'),
  product('P-4', 'Washer'),
  product('P-5', 'Screw'),
  product('P-6', 'Anchor'),
];

/** Everything between the search form and the table. */
async function between(app: TestApp, path: string): Promise<string> {
  const page = await app.get(path);
  expect(page.status).toBe(200);
  const match = page.text.match(/<form method="get" action="\/products">[\s\S]*?<\/form>([\s\S]*?)<div class="table">/);
  return match![1]!.trim();
}

const sentence = (text: string) => `<p class="count">${text}</p>`;
const rows = async (app: TestApp, path: string) =>
  [...(await app.get(path)).text.matchAll(/<td class="name">([^<]*)<\/td>/g)].map((match) => match[1]!.trim());

describe('product count with six products', () => {
  let app: TestApp;
  beforeAll(async () => {
    app = await startApp();
    for (const one of SIX) await addProduct(app.db.pool, one);
  });
  afterAll(() => app.stop());

  it('says the number with no search (AC1)', async () => {
    expect(await between(app, '/products')).toBe(sentence('6 products'));
  });

  it('says how many were found, with those rows in the table (AC2)', async () => {
    expect(await between(app, '/products?q=bolt')).toBe(sentence('2 of 6 products'));
    expect(await rows(app, '/products?q=bolt')).toEqual(['Hex bolt', 'Long bolt']);
  });

  it('says 0 of the total when nothing matches (AC3)', async () => {
    expect(await between(app, '/products?q=zzz')).toBe(sentence('0 of 6 products'));
  });

  it('keeps the "of" form when every product matches', async () => {
    expect(await between(app, '/products?q=P-')).toBe(sentence('6 of 6 products'));
  });

  it('treats an empty q or spaces only as no search (AC6)', async () => {
    expect(await between(app, '/products?q=')).toBe(sentence('6 products'));
    expect(await between(app, '/products?q=%20%20')).toBe(sentence('6 products'));
  });

  // AC7 is a regression guard: it passes before the change and must still pass after it.
  it('leaves the overview and the API unchanged (AC7)', async () => {
    expect((await app.get('/')).text).toMatch(/<dt><a href="\/products">Products<\/a><\/dt>\s*<dd>6<\/dd>/);
    const api = await app.get('/api/products?q=bolt');
    expect(Object.keys(api.json)).toEqual(['products']);
    expect(api.json.products).toHaveLength(2);
  });
});

describe('product count with no product and with one', () => {
  let app: TestApp;
  beforeAll(async () => {
    app = await startApp();
  });
  afterAll(() => app.stop());

  // One test, because the steps depend on their order: empty first, then one product.
  it('says 0 products, then uses the singular for one (AC4, AC5)', async () => {
    expect(await between(app, '/products')).toBe(sentence('0 products'));
    await addProduct(app.db.pool, SIX[0]!);
    expect(await between(app, '/products')).toBe(sentence('1 product'));
    expect(await between(app, '/products?q=bolt')).toBe(sentence('1 of 1 product'));
    expect(await between(app, '/products?q=zzz')).toBe(sentence('0 of 1 product'));
  });
});
```

### Step 2: run it and see it fail

Run `bash scripts/install.sh`, then `bash scripts/test.sh`.

Expected: the type check passes; vitest fails in `test/products-count.test.ts` only. Every test there fails because nothing stands between the form and the table (`expected '' to be '<p class="count">…</p>'`), except "leaves the overview and the API unchanged (AC7)", which passes. The script stops before pytest.

### Step 3: implement

In `src/products/store.ts`, after `listProducts`:

```ts
/** The number of all products. */
export async function countProducts(pool: pg.Pool): Promise<number> {
  // count(*) is a bigint; the type parser in db/pool.ts makes it a number.
  return (await pool.query('SELECT count(*) AS total FROM products')).rows[0].total;
}
```

In `src/products/routes.ts`, add `countProducts,` to the import from `./store.js` (before `findByBarcode`). Replace lines 41–45 of `productsPage` (from the function signature up to and including `<div class="table">`) with:

```ts
/** `total` counts all products; `products` are those the search found. */
function productsPage(products: Product[], search: string, total: number): Html {
  const noun = total === 1 ? 'product' : 'products';
  const count = search ? `${products.length} of ${total} ${noun}` : `${total} ${noun}`;
  return layout(
    'Products',
    html`<form method="get" action="/products"><label>Search <input type="search" name="q" value="${search}" /></label> <button>Search</button></form>
      <p class="count">${count}</p>
      <div class="table">
```

The rest of the template stays as it is. Replace the body of the `GET /products` handler with:

```ts
    handle: async ({ pool, query }) => {
      const search = searchText(query);
      // The list first, then the total: a product added in between can only raise the total.
      const products = await listProducts(pool, search);
      const total = search ? await countProducts(pool) : products.length;
      return { page: productsPage(products, search, total) };
    },
```

Do not use `Promise.all` here: the order of the two reads matters. Leave `listProducts`, the API route and `src/web/overview.ts` unchanged.

### Step 4: run the tests and the build

Run `bash scripts/test.sh`. Expected: passes (type check, all vitest files including `test/products-count.test.ts`, pytest).

Run `npm run build`. Expected: passes.

### Step 5: commit

Stage `test/products-count.test.ts`, `src/products/store.ts` and `src/products/routes.ts`.

Commit message: `feat: show the number of products on the products page (#188)`

## Acceptance criteria

| Criterion | Test in `test/products-count.test.ts` |
| --- | --- |
| 1 | says the number with no search |
| 2 | says how many were found, with those rows in the table |
| 3 | says 0 of the total when nothing matches |
| 4 | says 0 products, then uses the singular for one |
| 5 | says 0 products, then uses the singular for one |
| 6 | treats an empty q or spaces only as no search |
| 7 | leaves the overview and the API unchanged; the existing suite |
