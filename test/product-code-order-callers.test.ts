import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { startApp, type TestApp } from './helpers/app.js';
import { newOrder, newProduct } from './helpers/orders.js';

// These callers do not ask for a sort, so they keep the code order. Each product's name sorts in the opposite
// order to its code, so a caller that switched to name order would fail these tests.
const CODES = [
  { code: 'ZZ-9', name: 'Aardvark clip' },
  { code: 'A-2', name: 'zeta bolt' },
  { code: 'M-5', name: 'Middle nut' },
];

/** The positions of the codes in the page text, in the order the page lists them. */
function positionsOf(text: string, needles: string[]): number[] {
  return needles.map((needle) => text.indexOf(needle));
}

describe('product lists that keep the code order', () => {
  let app: TestApp;
  beforeAll(async () => {
    app = await startApp();
    for (const fields of CODES) await newProduct(app, { ...fields, reorderLevel: 0, stock: 0 });
  });
  afterAll(() => app.stop());

  it('lists the products in code order in the picker on the order page', async () => {
    const order = await newOrder(app);
    const page = (await app.get(`/orders/${order.id}`)).text;
    const positions = positionsOf(page, ['A-2 zeta bolt</option>', 'M-5 Middle nut</option>', 'ZZ-9 Aardvark clip</option>']);
    expect(positions.every((position) => position > 0)).toBe(true);
    expect([...positions].sort((a, b) => a - b)).toEqual(positions);
  });

  it('lists the products in code order in the picker on a price list page', async () => {
    const created = await app.post('/api/price-lists', { name: 'Code order list' });
    expect(created.status).toBe(201);
    const page = (await app.get(`/price-lists/${created.json.id}`)).text;
    const positions = positionsOf(page, ['A-2 zeta bolt</option>', 'M-5 Middle nut</option>', 'ZZ-9 Aardvark clip</option>']);
    expect(positions.every((position) => position > 0)).toBe(true);
    expect([...positions].sort((a, b) => a - b)).toEqual(positions);
  });

  it('lists the products in code order on the stock report', async () => {
    const page = (await app.get('/reports/stock')).text;
    const positions = positionsOf(page, ['>A-2</td>', '>M-5</td>', '>ZZ-9</td>']);
    expect(positions.every((position) => position > 0)).toBe(true);
    expect([...positions].sort((a, b) => a - b)).toEqual(positions);
  });
});
