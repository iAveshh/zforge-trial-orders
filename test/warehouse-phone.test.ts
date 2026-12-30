import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { startApp, type TestApp } from './helpers/app.js';

let app: TestApp;
beforeAll(async () => {
  app = await startApp();
});
afterAll(() => app.stop());

async function listed(): Promise<{ id: number; name: string; city: string; phone: string }[]> {
  return (await app.get('/api/warehouses')).json.warehouses;
}
const phoneOf = async (id: number) => (await listed()).find((warehouse) => warehouse.id === id)?.phone;
const add = (change: Record<string, unknown>) =>
  app.post('/api/warehouses', { name: `Depot ${Math.random().toString(36).slice(2)}`, city: 'Town', ...change });

describe('the phone of a warehouse in the API', () => {
  it.each(['1', '+44 (0)1632 960123', 'ask for Sam', 'x'.repeat(40)])('stores and returns %j', async (phone) => {
    const answer = await add({ phone });
    expect(answer.status).toBe(201);
    expect(answer.json.phone).toBe(phone);
    expect(await phoneOf(answer.json.id)).toBe(phone);
  });

  it('trims the value before counting it', async () => {
    const answer = await add({ phone: `  ${'x'.repeat(40)}  ` });
    expect(answer.status).toBe(201);
    expect(answer.json.phone).toBe('x'.repeat(40));
  });

  it.each([undefined, null, '', '   '])('answers an empty phone for %j', async (phone) => {
    const answer = await add({ phone });
    expect(answer.status).toBe(201);
    expect(answer.json.phone).toBe('');
    expect(await phoneOf(answer.json.id)).toBe('');
  });

  it.each(['x'.repeat(41), 5, 'a\u0000b'])('refuses %j and adds no warehouse', async (phone) => {
    const before = (await listed()).length;
    const answer = await add({ phone });
    expect(answer.status).toBe(400);
    expect(answer.json.error.code).toBe('invalid_input');
    expect(await listed()).toHaveLength(before);
  });

  it('gives a warehouse stored without one an empty phone', async () => {
    const result = await app.db.pool.query(`INSERT INTO warehouses (name, city) VALUES ('Old Depot', 'Town') RETURNING id`);
    expect(await phoneOf(result.rows[0].id)).toBe('');
  });
});
