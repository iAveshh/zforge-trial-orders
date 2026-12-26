# Plan: show the orders download as a button (issue-139)

Spec: `zforge-evidence/issue-139/spec.md`. Tier: medium. No migration, dependency, setting, API or `docs/api.md` change.

**Goal:** the "Download CSV" text link on the orders page looks like a button. It stays an `<a href="/api/orders.csv">`; the downloaded file does not change.

**Commands (the only ones used):** `bash scripts/test.sh` (full suite) and `npm run build`.

## Acceptance criteria to tasks

| Criterion | Covered by |
| --- | --- |
| 1. One "Download CSV" link for admin, staff, customer | Task 2, new `test/orders-download-button.test.ts` |
| 2. Class with border, padding, background | Task 2, same file |
| 3. Customer page keeps one form and one button | Existing `test/access-pages.test.ts` ("shows the orders list with no New order link and no form"), must stay green |
| 4. Header and every order, whatever page, search, status | Task 1 adds the `page` case; existing `orders-csv.test.ts`, `orders-status-filter.test.ts` (status), `orders.test.ts` ("leaves the API list and the CSV export whole under a customer search") |
| 5. A customer's file has only its own orders | Existing `test/access-ownership.test.ts` ("lists only its own orders in the API, and its own orders only in the CSV") |
| 6. `content-type` and `content-disposition` | Existing `test/orders-csv.test.ts` ("is sent as an attachment named orders.csv") |
| 7. No byte order mark | Task 1, new raw-bytes test |

## Task 1: guard the unchanged file

These are regression guards: they **pass on arrival**, because the route does not change. There is no failing step. The raw-bytes test is needed because `response.text()` strips a leading byte order mark, so no existing test would notice one.

Files: `test/orders-csv.test.ts`, `test/orders-paging.test.ts`.

1. In `test/orders-csv.test.ts`, inside `describe('golden bytes', ...)`, after the test `'is the header alone for an empty export'`, add:

```ts
  it('starts with the header in its raw bytes, with no byte order mark', async () => {
    const response = await fetch(`${app.base}/api/orders.csv`, { headers: { cookie: `session=${app.session}` } });
    const bytes = Buffer.from(await response.arrayBuffer());
    expect(bytes.subarray(0, 6).toString('latin1')).toBe('order,');
    expect([...bytes.subarray(0, 3)]).not.toEqual([0xef, 0xbb, 0xbf]);
  });
```

2. In `test/orders-paging.test.ts`, at the end of the test `'lists all 120 orders in the API and in the CSV'`, add:

```ts
    expect((await app.get('/api/orders.csv?page=2')).text).toBe(csv);
```

3. Run `bash scripts/test.sh`. Expected: passes.

Commit: `test: guard the orders CSV bytes and paging`

## Task 2: the link looks like a button

Files: `test/orders-download-button.test.ts` (new), `src/orders/pages.ts`, `src/web/layout.ts`.

1. Write the failing test, `test/orders-download-button.test.ts`:

```ts
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { hashPassword } from '../src/accounts/passwords.js';
import { createAccount, createSession } from '../src/accounts/store.js';
import { send, setupWorld, stopWorld, type World } from './helpers/access.js';
import { adminSession } from './helpers/app.js';

describe('the download button on the orders page (issue-139)', () => {
  let world: World;
  let tokens: [string, string][];

  beforeAll(async () => {
    world = await setupWorld();
    const { pool } = world.app.db;
    const staff = await createAccount(pool, 'download-staff@example.com', await hashPassword('staff-secret'), 'staff', null);
    tokens = [
      ['admin', await adminSession(world.app)],
      ['staff', await createSession(pool, staff)],
      ['customer', world.a.token],
    ];
  });

  afterAll(async () => {
    await stopWorld(world);
  });

  it('shows one Download CSV link with the button class to every role (criterion 1)', async () => {
    for (const [role, token] of tokens) {
      const answer = await send(world.app, 'GET', '/orders', token);
      expect(answer.status, role).toBe(200);
      expect(answer.text.match(/href="\/api\/orders\.csv"/g), role).toHaveLength(1);
      expect(answer.text, role).toContain('<a class="button" href="/api/orders.csv">Download CSV</a>');
    }
  });

  it('gives that class a border, padding and a background (criterion 2)', async () => {
    for (const [role, token] of tokens) {
      const { text } = await send(world.app, 'GET', '/orders', token);
      const style = /<style>([\s\S]*?)<\/style>/.exec(text)?.[1] ?? '';
      const rule = /a\.button\s*\{([^}]*)\}/.exec(style)?.[1] ?? '';
      expect(rule, role).toMatch(/\bborder:/);
      expect(rule, role).toMatch(/\bpadding:/);
      expect(rule, role).toMatch(/\bbackground:/);
    }
  });
});
```

2. Run `bash scripts/test.sh`. Expected: the two tests of the new file fail, in each role run if the script runs the suite more than once (the link has no class, the stylesheet has no `a.button` rule); all others pass.

3. In `src/orders/pages.ts`, in `ordersPage`, change only the download anchor in the first `<p>`:

```ts
    html`<p>${!customerView && html`<a href="/orders/new">New order</a> `}<a class="button" href="/api/orders.csv">Download CSV</a></p>
```

4. In `src/web/layout.ts`, in `STYLE`, after the line `a { color: #0b5cad; }`, add:

```css
  a.button { display: inline-block; padding: 0.4rem 0.7rem; border: 1px solid #767f89; border-radius: 4px; background: #f0f2f4; color: #1d2329; text-decoration: none; }
```

Do not change the global `button` rule, and put no literal `<button` or `<form` text in the stylesheet: tests count those in the whole page.

5. Run `bash scripts/test.sh`. Expected: passes, including `access-pages.test.ts` (criterion 3) and `orders.test.ts` ("links the CSV export from the orders list").
6. Run `npm run build`. Expected: passes.

Commit: `feat: show the orders download as a button (#139)`
