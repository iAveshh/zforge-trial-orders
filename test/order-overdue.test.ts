import { afterEach, describe, expect, it } from 'vitest';
import { createSession, createAccount } from '../src/accounts/store.js';
import { hashPassword } from '../src/accounts/passwords.js';
import { isOverdue } from '../src/orders/pages.js';
import { send } from './helpers/access.js';
import { startApp, type TestApp } from './helpers/app.js';
import { CUSTOMER } from './helpers/fixtures.js';
import { newOrder, newProduct, placedOrder, SHIPMENT } from './helpers/orders.js';

describe('isOverdue: a placed order past its delivery date', () => {
  const today = '2026-12-25';

  it("is overdue when a placed order's delivery date is before today", () => {
    expect(isOverdue({ status: 'placed', deliveryDate: '2026-12-24' }, today)).toBe(true);
  });

  it('is not overdue on the delivery date itself', () => {
    expect(isOverdue({ status: 'placed', deliveryDate: '2026-12-25' }, today)).toBe(false);
  });

  it('is not overdue when the delivery date is after today', () => {
    expect(isOverdue({ status: 'placed', deliveryDate: '2026-12-26' }, today)).toBe(false);
  });

  it('is not overdue without a delivery date', () => {
    expect(isOverdue({ status: 'placed', deliveryDate: null }, today)).toBe(false);
  });

  it('is not overdue for a draft, even with a past date', () => {
    expect(isOverdue({ status: 'draft', deliveryDate: '2020-01-01' }, today)).toBe(false);
  });

  it('is not overdue for a shipped order, even with a past date', () => {
    expect(isOverdue({ status: 'shipped', deliveryDate: '2020-01-01' }, today)).toBe(false);
  });

  it('is not overdue for a cancelled order, even with a past date', () => {
    expect(isOverdue({ status: 'cancelled', deliveryDate: '2020-01-01' }, today)).toBe(false);
  });
});

/** The table row of one order in the order list. */
function rowOf(page: string, id: number): string {
  const match = page.match(new RegExp(`<tr>\\s*<td><a href="/orders/${id}">#${id}</a></td>[\\s\\S]*?</tr>`));
  if (!match) throw new Error(`No row for order ${id}`);
  return match[0];
}

describe('order list: the Overdue mark on placed orders past their delivery date', () => {
  let app: TestApp | undefined;
  afterEach(async () => {
    await app?.stop();
    app = undefined;
  });

  /** An order whose delivery date is set directly, since a placed order gets today's date. */
  async function withDeliveryDate(id: number, date: string) {
    await app!.db.pool.query('UPDATE orders SET delivery_date = $2 WHERE id = $1', [id, date]);
  }

  it('marks a placed order whose delivery date is in the past', async () => {
    app = await startApp();
    const product = await newProduct(app, { stock: 10 });
    const order = await placedOrder(app, product.id);
    await withDeliveryDate(order.id, '2000-01-01');

    const page = (await app.get('/orders')).text;
    expect(rowOf(page, order.id)).toContain('placed Overdue');
  });

  it('does not mark a placed order whose delivery date is in the future', async () => {
    app = await startApp();
    const product = await newProduct(app, { stock: 10 });
    const order = await placedOrder(app, product.id);
    await withDeliveryDate(order.id, '2999-12-31');

    const page = (await app.get('/orders')).text;
    expect(rowOf(page, order.id)).not.toContain('Overdue');
  });

  it('does not mark a draft, even with a past delivery date', async () => {
    app = await startApp();
    const draft = await newOrder(app);
    await withDeliveryDate(draft.id, '2000-01-01');

    const page = (await app.get('/orders')).text;
    expect(rowOf(page, draft.id)).not.toContain('Overdue');
  });

  it('does not mark a shipped order, even with a past delivery date', async () => {
    app = await startApp();
    const product = await newProduct(app, { stock: 10 });
    const order = await placedOrder(app, product.id);
    await app.post(`/api/orders/${order.id}/ship`, SHIPMENT);
    await withDeliveryDate(order.id, '2000-01-01');

    const page = (await app.get('/orders')).text;
    expect(rowOf(page, order.id)).not.toContain('Overdue');
  });

  it('does not mark a cancelled order, even with a past delivery date', async () => {
    app = await startApp();
    const product = await newProduct(app, { stock: 10 });
    const order = await placedOrder(app, product.id);
    await app.post(`/api/orders/${order.id}/cancel`);
    await withDeliveryDate(order.id, '2000-01-01');

    const page = (await app.get('/orders')).text;
    expect(rowOf(page, order.id)).not.toContain('Overdue');
  });

  it('shows the mark to a customer on its own list, and the staff row for the same order matches', async () => {
    app = await startApp();
    const product = await newProduct(app, { stock: 10 });
    const customer = (await app.post('/api/customers', { ...CUSTOMER, email: 'overdue-customer@example.test' })).json;
    const accountId = await createAccount(
      app.db.pool,
      'overdue-customer@example.test',
      await hashPassword('customer-secret'),
      'customer',
      customer.id,
    );
    const token = await createSession(app.db.pool, accountId);
    const order = (await app.post('/api/orders', { customerId: customer.id, note: '' })).json;
    await app.post(`/api/orders/${order.id}/lines`, { productId: product.id, quantity: 1 });
    await app.post(`/api/orders/${order.id}/place`);
    await withDeliveryDate(order.id, '2000-01-01');

    const customerAnswer = await send(app, 'GET', '/orders', token);
    expect(customerAnswer.status).toBe(200);
    const staffRow = rowOf((await app.get('/orders')).text, order.id);
    expect(rowOf(customerAnswer.text, order.id)).toContain('placed Overdue');
    expect(staffRow).toContain('placed Overdue');
  });

  it('keeps the mark out of the order page, the customer-detail table and the CSV', async () => {
    app = await startApp();
    const product = await newProduct(app, { stock: 10 });
    const order = await placedOrder(app, product.id);
    await withDeliveryDate(order.id, '2000-01-01');

    const orderPage = await app.get(`/orders/${order.id}`);
    expect(orderPage.status).toBe(200);
    expect(orderPage.text).not.toContain('Overdue');

    const customerPage = await app.get(`/customers/${order.customerId}`);
    expect(customerPage.status).toBe(200);
    expect(customerPage.text).not.toContain('Overdue');

    const csv = await app.get('/api/orders.csv');
    expect(csv.status).toBe(200);
    expect(csv.text).not.toContain('Overdue');
  });
});
