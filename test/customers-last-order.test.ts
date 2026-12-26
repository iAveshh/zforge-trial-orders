import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { newestOrderByCustomer } from '../src/orders/store.js';
import { startApp, type TestApp } from './helpers/app.js';
import { CUSTOMER } from './helpers/fixtures.js';

let app: TestApp;
beforeAll(async () => {
  app = await startApp();
});
afterAll(() => app.stop());

let customers = 0;

async function newCustomer(): Promise<number> {
  customers += 1;
  const email = `last-order-${customers}@example.com`;
  return (await app.post('/api/customers', { ...CUSTOMER, name: `Last Order ${customers}`, email })).json.id;
}

async function newOrderOf(customerId: number): Promise<number> {
  return (await app.post('/api/orders', { customerId })).json.id;
}

async function createdAt(orderId: number, time: string): Promise<void> {
  await app.db.pool.query('UPDATE orders SET created_at = $2 WHERE id = $1', [orderId, time]);
}

describe('newestOrderByCustomer', () => {
  it('gives each customer the order created last, not the one with the highest id', async () => {
    const first = await newCustomer();
    const second = await newCustomer();
    const newest = await newOrderOf(first);
    const older = await newOrderOf(first);
    const other = await newOrderOf(second);
    await createdAt(newest, '2026-05-02T10:00:00Z');
    await createdAt(older, '2026-05-01T10:00:00Z');
    await createdAt(other, '2026-06-01T10:00:00Z');
    const orders = await newestOrderByCustomer(app.db.pool);
    expect(orders.get(first)).toEqual({ id: newest, createdAt: new Date('2026-05-02T10:00:00Z') });
    expect(orders.get(second)?.id).toBe(other);
  });

  it('takes the higher id on equal creation times', async () => {
    const customer = await newCustomer();
    const lower = await newOrderOf(customer);
    const higher = await newOrderOf(customer);
    await createdAt(higher, '2026-05-01T10:00:00Z');
    await createdAt(lower, '2026-05-01T10:00:00Z');
    expect((await newestOrderByCustomer(app.db.pool)).get(customer)?.id).toBe(higher);
  });

  it('has no entry for a customer without orders', async () => {
    const customer = await newCustomer();
    expect((await newestOrderByCustomer(app.db.pool)).has(customer)).toBe(false);
  });
});
