# Plan: change the note of a draft order (issue-181)

Spec: `zforge-evidence/issue-181/spec.md`. No migration and no new dependency.

Commands (only these): install `bash scripts/install.sh` (once, if dependencies are missing), tests `bash scripts/test.sh` (type check, vitest, pytest), build `npm run build`. The tests read the `ZFORGE_DB_*` variables from the environment.

## Task 1: read the new note

Files: create `test/order-note.test.ts`, edit `src/orders/input.ts`. Criteria 5, 6, 7.

Failing test first, in `test/order-note.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { readNoteChange } from '../src/orders/input.js';

describe('reading a new note', () => {
  it('trims the text and turns \r\n into \n', () => {
    expect(readNoteChange({ note: '  Side gate\r\nRing twice  ' })).toBe('Side gate\nRing twice');
  });

  it('takes an empty note, or one of spaces only, as no note', () => {
    expect(readNoteChange({ note: '' })).toBe('');
    expect(readNoteChange({ note: '   ' })).toBe('');
  });

  it('counts a \r\n as one character for the limit of 500', () => {
    const note = `${'a'.repeat(249)}\r\n${'b'.repeat(250)}`;
    expect(readNoteChange({ note })).toBe(`${'a'.repeat(249)}\n${'b'.repeat(250)}`);
    expect(() => readNoteChange({ note: `${'a'.repeat(250)}\r\n${'b'.repeat(250)}` })).toThrow('too long');
  });

  it('refuses a missing note, a note that is not text and a NUL character', () => {
    for (const fields of [{}, { note: null }, { note: 5 }, { note: ['x'] }]) {
      expect(() => readNoteChange(fields)).toThrow('Note must be text');
    }
    expect(() => readNoteChange({ note: 'a\u0000b' })).toThrow('not allowed');
  });
});
```

Run `bash scripts/test.sh`. Expected: fails (`readNoteChange` is not exported).

Implement in `src/orders/input.ts`, after `readNewOrder`:

```ts
/**
 * The new note of an order: it must be sent, and it may be empty. A browser sends the line breaks of a textarea
 * as \r\n but counts each as one character for maxlength, so they become \n before the limit is applied.
 */
export function readNoteChange(fields: Fields): string {
  const { note } = fields;
  if (typeof note !== 'string') throw invalid('Note must be text');
  return readText({ note: note.replace(/\r\n/g, '\n') }, 'note', 'Note', { max: 500, optional: true });
}
```

Run `bash scripts/test.sh`. Expected: passes.

Commit: `issue-181: read a new note of an order`

## Task 2: save the note, API and form routes

Files: edit `test/order-note.test.ts`, `src/orders/store.ts`, `src/orders/routes.ts`. Criteria 2, 3, 5, 6, 7, 8.

Failing tests first. Add these imports to `test/order-note.test.ts` (merge `afterEach, beforeEach` into the vitest import):

```ts
import { hashPassword } from '../src/accounts/passwords.js';
import { createAccount, createSession } from '../src/accounts/store.js';
import { send, setupWorld, stopWorld, UNKNOWN_ID, type World } from './helpers/access.js';
import { startApp, type TestApp } from './helpers/app.js';
import { newOrder, newProduct, SHIPMENT } from './helpers/orders.js';
```

and these blocks:

```ts
const noteOf = async (app: TestApp, id: number): Promise<string> =>
  (await app.db.pool.query('SELECT note FROM orders WHERE id = $1', [id])).rows[0].note;

async function staffSession(app: TestApp): Promise<string> {
  const id = await createAccount(app.db.pool, 'note-staff@example.com', await hashPassword('secret'), 'staff', null);
  return createSession(app.db.pool, id);
}

describe('changing the note of an order', () => {
  let app: TestApp;
  beforeEach(async () => {
    app = await startApp();
  });
  afterEach(async () => {
    await app.stop();
  });

  it('saves the trimmed note of a draft through the API and answers the order', async () => {
    const order = await newOrder(app, 'Old');
    const answer = await app.post(`/api/orders/${order.id}/note`, { note: '  New note  ' });
    expect(answer.status).toBe(200);
    expect(answer.json).toMatchObject({ id: order.id, note: 'New note', lines: [] });
    expect(await noteOf(app, order.id)).toBe('New note');
  });

  it('saves the note of the form and redirects to the order, with \r\n stored as \n', async () => {
    const order = await newOrder(app, 'Old');
    const answer = await app.form(`/orders/${order.id}/note`, { note: 'One\r\nTwo' });
    expect(answer.status).toBe(303);
    expect(answer.location).toBe(`/orders/${order.id}`);
    expect(await noteOf(app, order.id)).toBe('One\nTwo');
  });

  it('accepts and stores a note of 500 characters whose line break is sent as \r\n', async () => {
    const order = await newOrder(app, 'Old');
    const note = `${'a'.repeat(249)}\r\n${'b'.repeat(250)}`;
    expect((await app.form(`/orders/${order.id}/note`, { note })).status).toBe(303);
    expect(await noteOf(app, order.id)).toBe(`${'a'.repeat(249)}\n${'b'.repeat(250)}`);
  });

  it('removes the note for an empty text or spaces only', async () => {
    for (const note of ['', '   ']) {
      const order = await newOrder(app, 'Old');
      expect((await app.post(`/api/orders/${order.id}/note`, { note })).status).toBe(200);
      expect(await noteOf(app, order.id)).toBe('');
    }
  });

  it('lets staff change the note through both routes', async () => {
    const order = await newOrder(app, 'Old');
    const token = await staffSession(app);
    expect((await send(app, 'POST', `/api/orders/${order.id}/note`, token, { note: 'By API' })).status).toBe(200);
    expect(await noteOf(app, order.id)).toBe('By API');
    const cookie = { cookie: `session=${token}` };
    expect((await app.form(`/orders/${order.id}/note`, { note: 'By form' }, cookie)).status).toBe(303);
    expect(await noteOf(app, order.id)).toBe('By form');
  });

  it('refuses bad input with 400 invalid_input and changes nothing', async () => {
    const order = await newOrder(app, 'Old');
    for (const body of [{}, { note: null }, { note: 5 }, { note: 'x'.repeat(501) }, { note: 'a\u0000b' }]) {
      const answer = await app.post(`/api/orders/${order.id}/note`, body);
      expect(answer.status, JSON.stringify(body).slice(0, 40)).toBe(400);
      expect(answer.json.error.code).toBe('invalid_input');
    }
    expect((await app.form(`/orders/${order.id}/note`)).status).toBe(400);
    expect(await noteOf(app, order.id)).toBe('Old');
  });

  it('answers 409 not_draft for a placed, shipped or cancelled order, to admin and staff', async () => {
    const product = await newProduct(app, { stock: 100 });
    const ids: number[] = [];
    for (const last of ['place', 'ship', 'cancel']) {
      const order = await newOrder(app, 'Old');
      if (last !== 'cancel') {
        await app.post(`/api/orders/${order.id}/lines`, { productId: product.id, quantity: 1 });
        expect((await app.post(`/api/orders/${order.id}/place`)).status).toBe(200);
      }
      if (last === 'ship') expect((await app.post(`/api/orders/${order.id}/ship`, SHIPMENT)).status).toBe(200);
      if (last === 'cancel') expect((await app.post(`/api/orders/${order.id}/cancel`)).status).toBe(200);
      ids.push(order.id);
    }
    const token = await staffSession(app);
    for (const id of ids) {
      const api = await app.post(`/api/orders/${id}/note`, { note: 'New' });
      expect(api.status).toBe(409);
      expect(api.json.error.code).toBe('not_draft');
      const form = await app.form(`/orders/${id}/note`, { note: 'New' });
      expect(form.status).toBe(409);
      expect(form.text).toContain('data-code="not_draft"');
      expect((await send(app, 'POST', `/api/orders/${id}/note`, token, { note: 'New' })).status).toBe(409);
      const cookie = { cookie: `session=${token}` };
      expect((await app.form(`/orders/${id}/note`, { note: 'New' }, cookie)).status).toBe(409);
      expect(await noteOf(app, id)).toBe('Old');
    }
  });

  it('answers 404 not_found for an unknown order', async () => {
    const api = await app.post(`/api/orders/${UNKNOWN_ID}/note`, { note: 'New' });
    expect(api.status).toBe(404);
    expect(api.json.error.code).toBe('not_found');
    expect((await app.form(`/orders/${UNKNOWN_ID}/note`, { note: 'New' })).status).toBe(404);
  });
});

describe('changing the note as a customer', () => {
  let world: World;
  beforeEach(async () => {
    world = await setupWorld();
  });
  afterEach(async () => {
    await stopWorld(world);
  });

  it('answers 403 not_allowed on both routes, also for its own draft', async () => {
    const { app, a } = world;
    const api = await send(app, 'POST', `/api/orders/${a.draft}/note`, a.token, { note: 'Mine' });
    expect(api.status).toBe(403);
    expect(api.json.error.code).toBe('not_allowed');
    const form = await app.form(`/orders/${a.draft}/note`, { note: 'Mine' }, { cookie: `session=${a.token}` });
    expect(form.status).toBe(403);
    expect(form.text).toContain('data-code="not_allowed"');
    expect(await noteOf(app, a.draft)).toBe('');
  });
});
```

Run `bash scripts/test.sh`. Expected: fails. The save, form, 500-character, removal, staff, invalid-input and 409 tests fail because the routes do not exist. The unknown-order test and the customer test may already pass; they guard the finished routes.

Implement. In `src/orders/store.ts`, after `addLine`:

```ts
/** Changes the note of a draft order. The order row is locked, so it cannot be placed or cancelled meanwhile. */
export function changeNote(pool: pg.Pool, orderId: number, note: string): Promise<Order> {
  return inTransaction(pool, async (client) => {
    if ((await lockOrder(client, orderId)) !== 'draft') {
      throw conflict('not_draft', 'The note can be changed on a draft order only');
    }
    await client.query('UPDATE orders SET note = $2 WHERE id = $1', [orderId, note]);
    return getOrder(client, orderId);
  });
}
```

In `src/orders/routes.ts`: import `readNoteChange` from `./input.js` and `changeNote` from `./store.js`, and add after `...action('ship', ship),`:

```ts
  ...action('note', async ({ pool, id, fields }) => changeNote(pool, id, readNoteChange(fields))),
```

`action` registers `POST /api/orders/:id/note` and `POST /orders/:id/note`. Neither is `customerAllowed`. Do not change the lists in `test/access-gate.test.ts`.

Run `bash scripts/test.sh`. Expected: passes.

Commit: `issue-181: change the note of a draft order`

## Task 3: the form on the order page

Files: edit `test/order-note.test.ts`, `src/orders/pages.ts`. Criteria 1, 4.

Failing tests first:

```ts
const noteForm = (page: string, id: number) =>
  page.match(new RegExp(`<form[^>]*action="/orders/${id}/note">[\\s\\S]*?</form>`))?.[0];

describe('the note form on the order page', () => {
  let world: World;
  beforeEach(async () => {
    world = await setupWorld();
  });
  afterEach(async () => {
    await stopWorld(world);
  });

  it('holds the present note, escaped and without added whitespace, for admin and staff', async () => {
    const { app, a } = world;
    const token = await staffSession(app);
    const empty = noteForm((await app.get(`/orders/${a.draft}`)).text, a.draft);
    expect(empty).toContain('<textarea name="note" maxlength="500" rows="3"></textarea>');

    await app.form(`/orders/${a.draft}/note`, { note: 'Gate </textarea> & bell\r\nTwice' });
    for (const page of [await app.get(`/orders/${a.draft}`), await send(app, 'GET', `/orders/${a.draft}`, token)]) {
      expect(noteForm(page.text, a.draft)).toContain(
        '<textarea name="note" maxlength="500" rows="3">Gate &lt;/textarea&gt; &amp; bell\nTwice</textarea>',
      );
      expect(page.text).toMatch(/<dt>Note<\/dt>\s*<dd>Gate &lt;\/textarea&gt;/);
    }
  });

  it('is not there for a placed, shipped or cancelled order, or for a customer', async () => {
    const { app, a } = world;
    for (const id of [a.placed, a.shipped]) {
      expect(noteForm((await app.get(`/orders/${id}`)).text, id)).toBeUndefined();
    }
    for (const id of [a.draft, a.placed, a.shipped]) {
      expect(noteForm((await send(app, 'GET', `/orders/${id}`, a.token)).text, id)).toBeUndefined();
    }
    expect((await app.post(`/api/orders/${a.draft}/cancel`)).status).toBe(200);
    expect(noteForm((await app.get(`/orders/${a.draft}`)).text, a.draft)).toBeUndefined();
    expect(noteForm((await send(app, 'GET', `/orders/${a.draft}`, a.token)).text, a.draft)).toBeUndefined();
  });
});
```

Run `bash scripts/test.sh`. Expected: the first new test fails (no form on the page).

Implement in `src/orders/pages.ts`, after `addLineForm`. The value sits directly between the textarea tags:

```ts
/** The form to change the note of a draft. No whitespace around the value: it would show in the field. */
function noteForm(order: Order): Html {
  return html`<form class="fields" method="post" action="/orders/${order.id}/note">
    <label>Note <textarea name="note" maxlength="500" rows="3">${order.note}</textarea></label>
    <button>Save note</button>
  </form>`;
}
```

In `orderPage`, replace the last template line with:

```ts
      ${staff && order.status === 'draft' && noteForm(order)}
      ${staff && actions(order, mayCancelPlaced)} ${staff && order.status === 'draft' && addLineForm(order, staff.products)}`,
```

The read-only Note entry stays as it is.

Run `bash scripts/test.sh`. Expected: passes.

Commit: `issue-181: note form on the page of a draft order`

## Task 4: documentation

Files: edit `test/docs.test.ts`, `docs/api.md`, `README.md`.

Failing test first, appended to `test/docs.test.ts`:

```ts
describe('documentation of changing the note of a draft', () => {
  const call = '`POST /api/orders/:id/note`';
  const lineStarting = (start: string) => API.split('\n').find((line) => line.startsWith(start)) ?? '';

  it('describes the call, names it in the error rows and says it in the README', () => {
    expect(lineStarting(`| ${call} |`)).not.toBe('');
    for (const code of ['invalid_input', 'too_large', 'foreign_origin', 'not_found', 'not_draft', 'internal_error']) {
      expect(lineStarting(`| \`${code}\` |`), code).toContain(call);
    }
    expect(README).toContain('The note of a draft can be changed');
  });
});
```

Run `bash scripts/test.sh`. Expected: the new test fails.

Implement in `docs/api.md`:

- Table of order calls, after the `POST /api/orders/:id/lines` row:
  `` | `POST /api/orders/:id/note` | `{ "note": "Ring first" }` | changes the note of a draft and returns the order; `note` is required, is trimmed, is at most 500 characters (a `\r\n` is stored and counted as `\n`), and an empty text removes it. Any other status answers 409 `not_draft`. Admin and staff only | ``
- Add `` `POST /api/orders/:id/note` `` to the Calls column of `invalid_input`, `too_large`, `foreign_origin` and `internal_error` (after `POST /api/orders/:id/lines` in each), of `not_found` as `` `POST /api/orders/:id/note` (order) ``, and of `not_draft`.
- `not_draft` meaning: "Lines are added to, or the note is changed of, an order that is not a draft."

In `README.md`, first bullet of "How it works", after "Lines can be added to drafts only." add: "The note of a draft can be changed, on its page or through the API."

Run `bash scripts/test.sh`. Expected: passes. Then run `npm run build`. Expected: passes.

Commit: `issue-181: document changing the note of a draft`

## Acceptance criteria to tasks

| Criterion | Task |
|---|---|
| 1 form with present note, saves and redirects | 2, 3 |
| 2 API saves trimmed note | 2 |
| 3 409 `not_draft` | 2 |
| 4 no form otherwise | 3 |
| 5 empty note removes | 1, 2 |
| 6 400 `invalid_input` | 1, 2 |
| 7 500 characters with `\r\n` | 1 (reader), 2 (stored with `\n`) |
| 8 customer 403, unknown order 404 | 2 |
