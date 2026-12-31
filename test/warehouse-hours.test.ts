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
