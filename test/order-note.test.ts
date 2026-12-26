import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { hashPassword } from '../src/accounts/passwords.js';
import { createAccount, createSession } from '../src/accounts/store.js';
import { readNoteChange } from '../src/orders/input.js';
import { send, setupWorld, stopWorld, UNKNOWN_ID, type World } from './helpers/access.js';
import { startApp, type TestApp } from './helpers/app.js';
import { newOrder, newProduct, SHIPMENT } from './helpers/orders.js';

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
