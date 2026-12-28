# Plan: show the number of customers on the customers page (issue-212)

The customers page will say how many customers there are, above its table. One small task: no database, API or setting changes.

Spec: `zforge-evidence/issue-212/spec.md`.

## Global constraints

- Text is exactly `N customers`, or `1 customer` when `N` is 1. With no customers it is `0 customers`.
- Markup is `<p class="count">…</p>`, directly above the customers table, as on the products page. The `count` style already exists.
- `N` is the length of the list the page already loads. No new query.
- The overview page, the customers API, the customers-per-country table and the sort by city do not change.
- Tests read the database settings from the environment (`ZFORGE_DB_*`). Do not start services or hard-code their values.

## Acceptance criteria

| Criterion | Covered by |
| --- | --- |
| 1. The number is above the table | Task 1, the test with two and twelve customers |
| 2. `1 customer` | Task 1, the test with one customer |
| 3. `0 customers` | Task 1, the test with no customers |
| 4. Same number when sorted by city | Task 1, the `?sort=city` checks |
| 5. Overview and API unchanged | Task 1, the regression test |

### Task 1: The customers page shows how many customers there are

**Files:**
- Create: `test/customers-count.test.ts`
- Modify: `src/customers/routes.ts` (function `customersPage`)
- Modify: `README.md` (add one bullet next to the line about customers per country)

- [ ] **Step 1: Write the failing test** in `test/customers-count.test.ts`

```ts
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { startApp, type TestApp } from './helpers/app.js';
import { CUSTOMER } from './helpers/fixtures.js';

let app: TestApp;
beforeAll(async () => {
  app = await startApp();
});
afterAll(() => app.stop());

let added = 0;
async function addCustomers(count: number): Promise<void> {
  for (let i = 0; i < count; i++) {
    added++;
    const email = `count-${added}@example.com`;
    const response = await app.post('/api/customers', { ...CUSTOMER, name: `Count ${added}`, email });
    expect(response.status).toBe(201);
  }
}

/** The text of the count paragraph directly above the customers table, on the page sorted by name and by city. */
async function shown(): Promise<(string | undefined)[]> {
  const texts = [];
  for (const path of ['/customers', '/customers?sort=city']) {
    const page = await app.get(path);
    expect(page.status).toBe(200);
    const match = /<p class="count">([^<]*)<\/p>\s*<div class="table">\s*<table>\s*<thead>\s*<tr>\s*<th>Name<\/th>/.exec(page.text);
    texts.push(match?.[1]);
  }
  return texts;
}

const both = (text: string) => [text, text];

describe('customer count on the customers page', () => {
  // One test, because the steps depend on their order: the list only grows.
  it('says 0 customers, 1 customer, then the plural (AC1 to AC4)', async () => {
    expect(await shown()).toEqual(both('0 customers'));
    await addCustomers(1);
    expect(await shown()).toEqual(both('1 customer'));
    await addCustomers(1);
    expect(await shown()).toEqual(both('2 customers'));
    await addCustomers(10);
    expect(await shown()).toEqual(both('12 customers'));
    expect((await app.get('/customers')).text.split('class="count"')).toHaveLength(2);
  });

  // A regression guard: it passes before the change and must still pass after it.
  it('leaves the overview and the API unchanged (AC5)', async () => {
    const api = await app.get('/api/customers');
    expect(Object.keys(api.json)).toEqual(['customers']);
    const overview = (await app.get('/')).text;
    expect(overview).toMatch(new RegExp(`<dt><a href="/customers">Customers</a></dt>\\s*<dd>${api.json.customers.length}</dd>`));
    expect(overview).not.toContain('class="count"');
  });
});
```

- [ ] **Step 2: Run the test and see it fail**

Run: `bash scripts/test.sh`
Expected: the type check passes. The first test of `test/customers-count.test.ts` fails: it gets `[undefined, undefined]` instead of `0 customers` twice. All other tests pass. The script stops there with a non-zero exit code.

- [ ] **Step 3: Add the count to the page** in `src/customers/routes.ts`

In `customersPage`, replace

```ts
  return layout(
    'Customers',
    html`<div class="table">
        <table>
```

with

```ts
  const count = customers.length === 1 ? '1 customer' : `${customers.length} customers`;
  return layout(
    'Customers',
    html`<p class="count">${count}</p>
      <div class="table">
        <table>
```

- [ ] **Step 4: Say it in the README**

In `README.md`, add this bullet directly above the bullet that starts "The customers page shows the number of customers in each country":

```markdown
- The customers page shows the number of customers above its table.
```

- [ ] **Step 5: Run the tests and the build**

Run: `bash scripts/test.sh`
Expected: passes (type check, all tests including the new ones, invoice service tests).

Run: `npm run build`
Expected: passes.

- [ ] **Step 6: Commit**

```bash
git add test/customers-count.test.ts src/customers/routes.ts README.md
git commit -m "Show the number of customers on the customers page (#212)"
```
