import { afterEach, describe, expect, it } from 'vitest';
import { startApp, type TestApp } from './helpers/app.js';

describe('warehouses of one city over the API', () => {
  let app: TestApp | undefined;
  afterEach(async () => {
    await app?.stop();
    app = undefined;
  });

  /** Main (Millbrook, from the seed), North (Eastford) and South, stored with spaces and capitals around its city. */
  async function withWarehouses(): Promise<TestApp> {
    const started = await startApp();
    await started.post('/api/warehouses', { name: 'North', city: 'Eastford' });
    await started.db.pool.query("INSERT INTO warehouses (name, city) VALUES ('South', ' MILLBROOK ')");
    return started;
  }

  it('lists only the warehouses of the city asked for, equal to the matching entries of the full list', async () => {
    app = await withWarehouses();
    const all = (await app.get('/api/warehouses')).json.warehouses;
    const expected = all.filter((w: { name: string }) => w.name === 'Main' || w.name === 'South');
    const response = await app.get('/api/warehouses?city=Millbrook');
    expect(response.status).toBe(200);
    expect(response.json).toEqual({ warehouses: expected });
    expect(response.json.warehouses.map((w: { name: string }) => w.name)).toEqual(['Main', 'South']);
    expect(Object.keys(response.json.warehouses[0]).sort()).toEqual(['city', 'hours', 'id', 'name', 'phone']);
  });

  it('ignores letter case and spaces around the city', async () => {
    app = await withWarehouses();
    const plain = (await app.get('/api/warehouses?city=Millbrook')).json;
    expect((await app.get('/api/warehouses?city=%20millbrook%20')).json).toEqual(plain);
    expect((await app.get('/api/warehouses?city=MILLBROOK')).json).toEqual(plain);
  });

  it('answers an empty list for a partial or unknown city, with status 200', async () => {
    app = await withWarehouses();
    const partial = await app.get('/api/warehouses?city=Mill');
    expect(partial.status).toBe(200);
    expect(partial.json).toEqual({ warehouses: [] });
    const unknown = await app.get('/api/warehouses?city=Nowhere');
    expect(unknown.status).toBe(200);
    expect(unknown.json).toEqual({ warehouses: [] });
  });

  it('treats % and _ as plain characters, so they match nothing', async () => {
    app = await withWarehouses();
    expect((await app.get('/api/warehouses?city=%25')).json).toEqual({ warehouses: [] });
    expect((await app.get('/api/warehouses?city=_')).json).toEqual({ warehouses: [] });
    expect((await app.get('/api/warehouses?city=Millbro_k')).json).toEqual({ warehouses: [] });
    expect((await app.get('/api/warehouses?city=Mill%25')).json).toEqual({ warehouses: [] });
  });

  it('gives the full list for a blank city, the same as without city', async () => {
    app = await withWarehouses();
    const plain = (await app.get('/api/warehouses')).json;
    expect((await app.get('/api/warehouses?city=')).json).toEqual(plain);
    expect((await app.get('/api/warehouses?city=%20%20')).json).toEqual(plain);
  });
});
