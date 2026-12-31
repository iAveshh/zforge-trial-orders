import { afterEach, describe, expect, it } from 'vitest';
import { startApp, type TestApp } from './helpers/app.js';

describe('warehouses API: update one warehouse by PUT', () => {
  let app: TestApp | undefined;
  afterEach(async () => {
    await app?.stop();
    app = undefined;
  });

  /** A PUT made with a session cookie and optional headers, not the helper's (which has no put). */
  async function putWith(base: string, path: string, body: unknown, token: string | undefined, headers: Record<string, string> = {}) {
    const cookie: Record<string, string> = token === undefined ? {} : { cookie: `session=${token}` };
    const response = await fetch(base + path, {
      method: 'PUT',
      headers: { 'content-type': 'application/json', ...cookie, ...headers },
      body: typeof body === 'string' ? body : JSON.stringify(body),
    });
    const text = await response.text();
    return { status: response.status, json: text.startsWith('{') ? JSON.parse(text) : undefined };
  }

  async function mainId(test: TestApp): Promise<number> {
    const list = await test.get('/api/warehouses');
    return list.json.warehouses.find((warehouse: { name: string }) => warehouse.name === 'Main').id;
  }

  async function mainRow(test: TestApp) {
    return (await test.db.pool.query("SELECT id, name, city, phone FROM warehouses WHERE name = 'Main'")).rows[0];
  }

  it('refuses a PUT from another site with 403 foreign_origin and changes no row', async () => {
    app = await startApp();
    const id = await mainId(app);
    const before = await mainRow(app);
    const answer = await putWith(app.base, `/api/warehouses/${id}`, { city: 'Elsewhere', phone: '555' }, app.session, {
      origin: 'http://evil.example',
    });
    expect(answer.status).toBe(403);
    expect(answer.json.error.code).toBe('foreign_origin');
    expect(await mainRow(app)).toEqual(before);
  });

  it('refuses a PUT from another site to an unknown path with 403 foreign_origin, as a POST is', async () => {
    app = await startApp();
    const answer = await putWith(app.base, '/api/nope', {}, app.session, { origin: 'http://evil.example' });
    expect(answer.status).toBe(403);
    expect(answer.json.error.code).toBe('foreign_origin');
  });
});
