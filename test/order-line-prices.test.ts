import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { addCustomer, setCustomerPriceList } from '../src/customers/store.js';
import { addLine, createOrder, getOrder, listLines, listOrderExport, placeOrder } from '../src/orders/store.js';
import { addPriceList, setPrice } from '../src/price-lists/store.js';
import { addProduct } from '../src/products/store.js';
import { createTestDatabase, type TestDatabase } from './helpers/database.js';
import { CUSTOMER, WIDGET } from './helpers/fixtures.js';

let db: TestDatabase;
beforeAll(async () => {
  db = await createTestDatabase();
});
afterAll(() => db.drop());

async function rejected(promise: Promise<unknown>): Promise<unknown> {
  try {
    await promise;
  } catch (error) {
    return error;
  }
  throw new Error('the promise did not reject');
}

describe('line prices: the customer list price on a new line', () => {
  let productId: number;
  let listId: number;
  beforeAll(async () => {
    productId = (await addProduct(db.pool, { ...WIDGET, code: 'LIST-1', priceCents: 500 })).id;
    listId = (await addPriceList(db.pool, 'Contract prices')).id;
    await setPrice(db.pool, listId, { productId, priceCents: 420 });
  });

  it('a customer whose list has the product gets the list price on a new line', async () => {
    const customer = await addCustomer(db.pool, { ...CUSTOMER, email: 'contract@harbour.example.com' });
    await setCustomerPriceList(db.pool, customer.id, listId);
    const order = await createOrder(db.pool, customer.id, '');
    const updated = await addLine(db.pool, order.id, productId, 3);
    expect(updated.lines).toEqual([expect.objectContaining({ productId, quantity: 3, unitPriceCents: 420 })]);
  });

  it('a product on the list gives exactly one line', async () => {
    const customer = await addCustomer(db.pool, { ...CUSTOMER, email: 'one-line@harbour.example.com' });
    await setCustomerPriceList(db.pool, customer.id, listId);
    const order = await createOrder(db.pool, customer.id, '');
    await addLine(db.pool, order.id, productId, 1);
    expect(await listLines(db.pool, order.id)).toHaveLength(1);
  });
});

describe('line prices: a list change that is not committed yet', () => {
  it('stores the committed list price and does not wait for the open change', async () => {
    const productId = (await addProduct(db.pool, { ...WIDGET, code: 'OPEN-1', priceCents: 500 })).id;
    const listId = (await addPriceList(db.pool, 'Open change')).id;
    await setPrice(db.pool, listId, { productId, priceCents: 420 });
    const customer = await addCustomer(db.pool, { ...CUSTOMER, email: 'open@harbour.example.com' });
    await setCustomerPriceList(db.pool, customer.id, listId);
    const order = await createOrder(db.pool, customer.id, '');

    const other = await db.pool.connect();
    let committed = false;
    try {
      await other.query('BEGIN');
      await other.query('UPDATE price_list_prices SET price_cents = 480 WHERE price_list_id = $1 AND product_id = $2', [
        listId,
        productId,
      ]);

      const first = await addLine(db.pool, order.id, productId, 1);
      expect(first.lines).toEqual([expect.objectContaining({ unitPriceCents: 420 })]);

      await other.query('COMMIT');
      committed = true;
    } finally {
      // A failed assertion must not leave the change open and hold its row.
      if (!committed) await other.query('ROLLBACK');
      other.release();
    }

    const second = await addLine(db.pool, order.id, productId, 1);
    expect(second.lines.map((line) => line.unitPriceCents)).toEqual([420, 480]);
  }, 5000);
});

describe('line prices: existing lines keep their price', () => {
  it('keeps the list price of a line when the list price changes or the list is removed', async () => {
    const productId = (await addProduct(db.pool, { ...WIDGET, code: 'KEEP-1', priceCents: 500 })).id;
    const listId = (await addPriceList(db.pool, 'Keep prices')).id;
    await setPrice(db.pool, listId, { productId, priceCents: 420 });
    const customer = await addCustomer(db.pool, { ...CUSTOMER, email: 'keep@harbour.example.com' });
    await setCustomerPriceList(db.pool, customer.id, listId);
    const order = await createOrder(db.pool, customer.id, '');
    await addLine(db.pool, order.id, productId, 2);
    const totalBefore = (await listOrderExport(db.pool)).find((row) => row.id === order.id)?.totalCents;

    await setPrice(db.pool, listId, { productId, priceCents: 470 });
    await setCustomerPriceList(db.pool, customer.id, null);

    expect((await getOrder(db.pool, order.id)).lines).toEqual([expect.objectContaining({ unitPriceCents: 420 })]);
    expect((await listOrderExport(db.pool)).find((row) => row.id === order.id)?.totalCents).toBe(totalBefore);
  });

  it('keeps the price of a line when the product price changes', async () => {
    const productId = (await addProduct(db.pool, { ...WIDGET, code: 'KEEP-2', priceCents: 500 })).id;
    const customer = await addCustomer(db.pool, { ...CUSTOMER, email: 'keep-product@harbour.example.com' });
    const order = await createOrder(db.pool, customer.id, '');
    await addLine(db.pool, order.id, productId, 1);

    await db.pool.query('UPDATE products SET price_cents = 700 WHERE id = $1', [productId]);

    expect((await getOrder(db.pool, order.id)).lines).toEqual([expect.objectContaining({ unitPriceCents: 500 })]);
  });
});

describe('line prices: customers without a list, missing product, placed order', () => {
  let productId: number;
  beforeAll(async () => {
    productId = (await addProduct(db.pool, { ...WIDGET, priceCents: 500 })).id;
  });

  it('a customer with no list gets the normal product price on a new line', async () => {
    const customer = await addCustomer(db.pool, CUSTOMER);
    const order = await createOrder(db.pool, customer.id, '');
    const updated = await addLine(db.pool, order.id, productId, 2);
    expect(updated.lines).toEqual([expect.objectContaining({ productId, quantity: 2, unitPriceCents: 500 })]);
  });

  it('a customer whose list does not contain the product gets the normal product price', async () => {
    const list = await addPriceList(db.pool, 'Only other products');
    const customer = await addCustomer(db.pool, { ...CUSTOMER, email: 'list@harbour.example.com' });
    await setCustomerPriceList(db.pool, customer.id, list.id);
    const order = await createOrder(db.pool, customer.id, '');
    const updated = await addLine(db.pool, order.id, productId, 1);
    expect(updated.lines).toEqual([expect.objectContaining({ productId, unitPriceCents: 500 })]);
  });

  it('refuses a missing product with not_found and saves no line', async () => {
    const customer = await addCustomer(db.pool, { ...CUSTOMER, email: 'missing@harbour.example.com' });
    const order = await createOrder(db.pool, customer.id, '');
    const error = await rejected(addLine(db.pool, order.id, 999_999, 1));
    expect(error).toMatchObject({ status: 404, code: 'not_found' });
    expect(await listLines(db.pool, order.id)).toEqual([]);
  });

  it('refuses a line on an order that is placed, with not_draft, and saves no line', async () => {
    const customer = await addCustomer(db.pool, { ...CUSTOMER, email: 'placed@harbour.example.com' });
    const order = await createOrder(db.pool, customer.id, '');
    await addLine(db.pool, order.id, productId, 1);
    await placeOrder(db.pool, order.id);
    const before = await listLines(db.pool, order.id);
    const error = await rejected(addLine(db.pool, order.id, productId, 1));
    expect(error).toMatchObject({ status: 409, code: 'not_draft' });
    expect(await listLines(db.pool, order.id)).toEqual(before);
    expect((await getOrder(db.pool, order.id)).status).toBe('placed');
  });
});
