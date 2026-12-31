import { afterEach, describe, expect, it } from 'vitest';
import { startApp, type TestApp } from './helpers/app.js';

describe('warehouses table', () => {
  let app: TestApp | undefined;
  afterEach(async () => {
    await app?.stop();
    app = undefined;
  });

  it('has the Main warehouse in Millbrook from the start, and only that one', async () => {
    app = await startApp();
    const result = await app.db.pool.query('SELECT name, city FROM warehouses');
    expect(result.rows).toEqual([{ name: 'Main', city: 'Millbrook' }]);
  });

  it('refuses a second warehouse whose name differs only in case', async () => {
    app = await startApp();
    const insert = app.db.pool.query("INSERT INTO warehouses (name, city) VALUES ('main', 'Elsewhere')");
    await expect(insert).rejects.toMatchObject({ code: '23505' });
  });

  it('refuses a blank name', async () => {
    app = await startApp();
    const insert = app.db.pool.query("INSERT INTO warehouses (name, city) VALUES ('  ', 'Elsewhere')");
    await expect(insert).rejects.toMatchObject({ code: '23514' });
  });
});

describe('warehouses API', () => {
  let app: TestApp | undefined;
  afterEach(async () => {
    await app?.stop();
    app = undefined;
  });

  it('lists the Main warehouse with its id, name and city', async () => {
    app = await startApp();
    const response = await app.get('/api/warehouses');
    expect(response.status).toBe(200);
    expect(response.json).toEqual({
      warehouses: [{ id: expect.any(Number), name: 'Main', city: 'Millbrook', phone: '', hours: '' }],
    });
  });

  it('adds a warehouse with 201, and the list shows it after Main', async () => {
    app = await startApp();
    const created = await app.post('/api/warehouses', { name: 'North', city: 'Eastford' });
    expect(created.status).toBe(201);
    expect(created.json).toEqual({ id: expect.any(Number), name: 'North', city: 'Eastford', phone: '', hours: '' });
    const list = await app.get('/api/warehouses');
    expect(list.json.warehouses.map((warehouse: { name: string }) => warehouse.name)).toEqual(['Main', 'North']);
  });

  it('refuses a missing, empty or blank name or city with 400, and adds no row', async () => {
    app = await startApp();
    const bodies = [
      { city: 'Eastford' },
      { name: '', city: 'Eastford' },
      { name: '   ', city: 'Eastford' },
      { name: 'North' },
      { name: 'North', city: '' },
      { name: 'North', city: '  ' },
    ];
    for (const body of bodies) {
      const response = await app.post('/api/warehouses', body);
      expect(response.status).toBe(400);
      expect(response.json.error).toEqual({ code: 'invalid_input', message: expect.any(String) });
    }
    const count = await app.db.pool.query('SELECT count(*)::int AS n FROM warehouses');
    expect(count.rows[0].n).toBe(1);
  });

  it('refuses a name that exists in any letter case with 409 name_taken, and adds no row', async () => {
    app = await startApp();
    for (const name of ['Main', 'main', 'MAIN']) {
      const response = await app.post('/api/warehouses', { name, city: 'Eastford' });
      expect(response.status).toBe(409);
      expect(response.json.error).toEqual({
        code: 'name_taken',
        message: 'A warehouse with this name already exists',
      });
    }
    const count = await app.db.pool.query('SELECT count(*)::int AS n FROM warehouses');
    expect(count.rows[0].n).toBe(1);
  });

  it('refuses a name or city of 101 characters with 400, and accepts one of 100', async () => {
    app = await startApp();
    const tooLong = await app.post('/api/warehouses', { name: 'x'.repeat(101), city: 'Eastford' });
    expect(tooLong.status).toBe(400);
    expect(tooLong.json.error.code).toBe('invalid_input');
    const cityTooLong = await app.post('/api/warehouses', { name: 'North', city: 'x'.repeat(101) });
    expect(cityTooLong.status).toBe(400);
    expect(cityTooLong.json.error.code).toBe('invalid_input');
    const exact = await app.post('/api/warehouses', { name: 'x'.repeat(100), city: 'y'.repeat(100) });
    expect(exact.status).toBe(201);
  });
});
