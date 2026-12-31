import { afterEach, describe, expect, it } from 'vitest';
import { startApp, type TestApp } from './helpers/app.js';

describe('warehouses by a part of their name over the API', () => {
  let app: TestApp | undefined;
  afterEach(async () => {
    await app?.stop();
    app = undefined;
  });

  async function names(path: string): Promise<string[]> {
    const response = await app!.get(path);
    expect(response.status).toBe(200);
    return response.json.warehouses.map((w: { name: string }) => w.name);
  }

  it('lists the warehouses whose name holds the text, alone and together with a city', async () => {
    app = await startApp();
    await app.post('/api/warehouses', { name: 'North Main', city: 'Eastford' });
    await app.post('/api/warehouses', { name: 'South', city: 'Eastford' });
    expect(await names('/api/warehouses?name=%20MAIN%20')).toEqual(['Main', 'North Main']);
    expect(await names('/api/warehouses?name=main&city=Eastford')).toEqual(['North Main']);
    expect(await names('/api/warehouses?name=%25')).toEqual([]);
    expect(await names('/api/warehouses?name=')).toEqual(['Main', 'North Main', 'South']);
  });
});
