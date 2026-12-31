import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { startApp, type TestApp } from './helpers/app.js';

let app: TestApp;
beforeAll(async () => {
  app = await startApp();
});
afterAll(() => app.stop());

async function listed(): Promise<{ id: number; name: string; hours: string }[]> {
  return (await app.get('/api/warehouses')).json.warehouses;
}

describe('the opening hours of a warehouse in the API', () => {
  it('lists hours as the empty text for Main and for a warehouse added without hours', async () => {
    const added = await app.post('/api/warehouses', { name: `Depot ${Math.random().toString(36).slice(2)}`, city: 'Town' });
    expect(added.status).toBe(201);
    const byName = Object.fromEntries((await listed()).map((warehouse) => [warehouse.name, warehouse]));
    expect(byName['Main']?.hours).toBe('');
    expect(byName[added.json.name]?.hours).toBe('');
  });
});

const add = (change: Record<string, unknown>) =>
  app.post('/api/warehouses', { name: `Depot ${Math.random().toString(36).slice(2)}`, city: 'Town', ...change });

describe('adding a warehouse with opening hours', () => {
  it.each(['Mon-Fri 7:00-16:00', 'x'.repeat(60)])('stores, returns and lists %j', async (hours) => {
    const answer = await add({ hours });
    expect(answer.status).toBe(201);
    expect(answer.json.hours).toBe(hours);
    const stored = (await listed()).find((warehouse) => warehouse.id === answer.json.id);
    expect(stored?.hours).toBe(hours);
  });

  it('trims the hours before counting them', async () => {
    const answer = await add({ hours: `  ${'x'.repeat(60)}  ` });
    expect(answer.status).toBe(201);
    expect(answer.json.hours).toBe('x'.repeat(60));
  });

  it.each([undefined, null, '', '   '])('answers empty hours for %j', async (hours) => {
    const answer = await add({ hours });
    expect(answer.status).toBe(201);
    expect(answer.json.hours).toBe('');
  });

  it.each(['x'.repeat(61), 5, 'a\u0000b'])('refuses %j and adds no warehouse', async (hours) => {
    const before = (await listed()).length;
    const answer = await add({ hours });
    expect(answer.status).toBe(400);
    expect(answer.json.error.code).toBe('invalid_input');
    expect(await listed()).toHaveLength(before);
  });
});
