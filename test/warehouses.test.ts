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
