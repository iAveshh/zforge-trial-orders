import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { hashPassword } from '../src/accounts/passwords.js';
import { createAccount, createSession } from '../src/accounts/store.js';
import { send } from './helpers/access.js';
import { adminSession, startApp, type TestApp } from './helpers/app.js';
import { CUSTOMER } from './helpers/fixtures.js';
import { newProduct, SHIPMENT } from './helpers/orders.js';

/** The text of each warning on a page. */
const warningsOf = (page: string) => [...page.matchAll(/<p class="warning">([^<]*)<\/p>/g)].map((match) => match[1]);

const warning = (code: string, quantity: number, largest: number) =>
  `Unusually large quantity of ${code}: ${quantity}. The largest quantity this customer ordered before is ${largest}.`;

describe('order page: unusually large quantities on a draft', () => {
  let app: TestApp;
  let box: { id: number; code: string };
  let tape: { id: number; code: string };

  beforeAll(async () => {
    app = await startApp();
    box = await newProduct(app, { stock: 100_000 });
    tape = await newProduct(app, { stock: 100_000 });
  });
  afterAll(async () => {
    await app.stop();
  });

  const newCustomer = async (): Promise<number> => (await app.post('/api/customers', CUSTOMER)).json.id;

  /** A draft of this customer with one line for each [product, quantity]. */
  async function draft(customerId: number, ...lines: [{ id: number }, number][]): Promise<number> {
    const order = (await app.post('/api/orders', { customerId, note: '' })).json;
    for (const [product, quantity] of lines) {
      const added = await app.post(`/api/orders/${order.id}/lines`, { productId: product.id, quantity });
      expect(added.status).toBe(201);
    }
    return order.id;
  }

  async function placed(customerId: number, ...lines: [{ id: number }, number][]): Promise<number> {
    const id = await draft(customerId, ...lines);
    expect((await app.post(`/api/orders/${id}/place`)).status).toBe(200);
    return id;
  }

  const pageOf = async (id: number): Promise<string> => {
    const answer = await app.get(`/orders/${id}`);
    expect(answer.status).toBe(200);
    return answer.text;
  };

  it('warns about 5000 after 50, above the lines table, and the draft can still be placed', async () => {
    const customer = await newCustomer();
    await placed(customer, [box, 50]);
    const id = await draft(customer, [box, 5000]);

    const page = await pageOf(id);
    expect(warningsOf(page)).toEqual([warning(box.code, 5000, 50)]);
    expect(page.indexOf('class="warning"')).toBeLessThan(page.indexOf('<table>'));
    expect(page).toContain(`<form method="post" action="/orders/${id}/place"><button>Place order</button></form>`);

    const answer = await app.form(`/orders/${id}/place`);
    expect(answer.location).toBe(`/orders/${id}`);
    const after = await pageOf(id);
    expect(after).toMatch(/<dt>Status<\/dt>\s*<dd>placed<\/dd>/);
    expect(warningsOf(after)).toEqual([]);
  });

  it('warns above 10 times only', async () => {
    const customer = await newCustomer();
    await placed(customer, [box, 50]);
    expect(warningsOf(await pageOf(await draft(customer, [box, 500])))).toEqual([]);
    expect(warningsOf(await pageOf(await draft(customer, [box, 501])))).toEqual([warning(box.code, 501, 50)]);
  });

  it('adds up the lines of one product on the draft and on an earlier order, not different products', async () => {
    const customer = await newCustomer();
    await placed(customer, [box, 30], [tape, 40], [box, 20]);
    expect(warningsOf(await pageOf(await draft(customer, [box, 300], [box, 200])))).toEqual([]);
    expect(warningsOf(await pageOf(await draft(customer, [box, 300], [tape, 300])))).toEqual([]);
    expect(warningsOf(await pageOf(await draft(customer, [box, 300], [box, 201])))).toEqual([
      warning(box.code, 501, 50),
    ]);
  });

  it('compares a product never ordered with the largest quantity over all products', async () => {
    const customer = await newCustomer();
    await placed(customer, [box, 50]);
    await placed(customer, [box, 5]);
    expect(warningsOf(await pageOf(await draft(customer, [tape, 501])))).toEqual([warning(tape.code, 501, 50)]);
  });

  it('counts shipped orders', async () => {
    const customer = await newCustomer();
    const id = await placed(customer, [box, 50]);
    expect((await app.post(`/api/orders/${id}/ship`, SHIPMENT)).status).toBe(200);
    expect(warningsOf(await pageOf(await draft(customer, [box, 501])))).toEqual([warning(box.code, 501, 50)]);
  });

  it('shows nothing for a customer with no placed or shipped order', async () => {
    const customer = await newCustomer();
    await draft(customer, [box, 1]);
    expect(warningsOf(await pageOf(await draft(customer, [box, 5000])))).toEqual([]);
  });

  it('ignores drafts, cancelled orders and the orders of other customers', async () => {
    const customer = await newCustomer();
    await placed(customer, [box, 50]);
    await draft(customer, [box, 4000]);
    const cancelledDraft = await draft(customer, [box, 4000]);
    expect((await app.post(`/api/orders/${cancelledDraft}/cancel`)).status).toBe(200);
    const cancelled = await placed(customer, [box, 4000]);
    const admin = await adminSession(app);
    expect((await send(app, 'POST', `/api/orders/${cancelled}/cancel`, admin)).status).toBe(200);
    await placed(await newCustomer(), [box, 4000]);

    expect(warningsOf(await pageOf(await draft(customer, [box, 501])))).toEqual([warning(box.code, 501, 50)]);
  });

  it('shows the warning to the customer who views its own draft', async () => {
    const customer = await newCustomer();
    await placed(customer, [box, 50]);
    const id = await draft(customer, [box, 501]);
    const hash = await hashPassword('customer-secret');
    const account = await createAccount(app.db.pool, 'unusual@example.com', hash, 'customer', customer);
    const own = await send(app, 'GET', `/orders/${id}`, await createSession(app.db.pool, account));
    expect(own.status).toBe(200);
    expect(warningsOf(own.text)).toEqual([warning(box.code, 501, 50)]);
  });

  it('shows no warning on a placed order, however large', async () => {
    const customer = await newCustomer();
    await placed(customer, [box, 50]);
    expect(warningsOf(await pageOf(await placed(customer, [box, 5000])))).toEqual([]);
  });
});
