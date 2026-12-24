import type pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { placedEmail, shippedEmail } from '../src/orders/emails.js';
import type { Order } from '../src/orders/store.js';
import { startApp, type TestApp } from './helpers/app.js';
import { createTestDatabase } from './helpers/database.js';
import { CUSTOMER } from './helpers/fixtures.js';
import { newOrder, newProduct, placedOrder, SHIPMENT } from './helpers/orders.js';

const ORDER: Order = {
  id: 42,
  customerId: 7,
  customerName: 'Harbour Hardware',
  status: 'shipped',
  deliveryDate: '2026-12-28',
  note: '',
  createdAt: new Date('2026-12-24T09:00:00Z'),
  placedAt: new Date('2026-12-24T09:05:00Z'),
  invoiceId: null,
  invoiceNumber: null,
  lines: [],
  shipment: null,
};

describe('the text of the order e-mails', () => {
  it('names the order in the placed e-mail, with its delivery date', () => {
    const { subject, body } = placedEmail(ORDER);
    expect(subject).toContain('42');
    expect(body.length).toBeGreaterThan(0);
    expect(body).toContain('42');
    expect(body).toContain('2026-12-28');
  });

  it('gives the carrier and the tracking code as stored in the shipped e-mail', () => {
    const shipment = { carrier: 'Northern Freight', trackingCode: 'NF-000123', shippedAt: new Date() };
    const { subject, body } = shippedEmail(ORDER, shipment);
    expect(subject).toContain('42');
    expect(body).toContain('Northern Freight');
    expect(body).toContain('NF-000123');
  });
});

describe('the e-mail saved when an order is placed', () => {
  let app: TestApp;

  beforeAll(async () => {
    app = await startApp();
  });

  afterAll(() => app.stop());

  it('saves one waiting e-mail to the customer in the place transaction', async () => {
    const product = await newProduct(app);
    const order = await placedOrder(app, product.id);
    const rows = (
      await app.db.pool.query(`SELECT order_id, to_address, subject, body, status FROM emails WHERE order_id = $1`, [
        order.id,
      ])
    ).rows;
    expect(rows).toHaveLength(1);
    expect(rows[0].to_address).toBe(CUSTOMER.email);
    expect(rows[0].subject).not.toBe('');
    expect(rows[0].body).not.toBe('');
    expect(rows[0].status).toBe('waiting');
  });
});

describe('the e-mails saved by the other order changes', () => {
  let app: TestApp;

  beforeAll(async () => {
    app = await startApp();
  });

  afterAll(() => app.stop());

  async function emailCount(orderId: number): Promise<number> {
    const result = await app.db.pool.query('SELECT count(*)::int AS n FROM emails WHERE order_id = $1', [orderId]);
    return result.rows[0].n;
  }

  it('saves one waiting e-mail with the carrier and tracking code when an order ships', async () => {
    const product = await newProduct(app);
    const order = await placedOrder(app, product.id);
    const before = await emailCount(order.id);
    const shipped = await app.post(`/api/orders/${order.id}/ship`, SHIPMENT);
    expect(shipped.status).toBe(200);
    expect((await emailCount(order.id)) - before).toBe(1);
    const rows = (
      await app.db.pool.query(`SELECT body, status FROM emails WHERE order_id = $1 ORDER BY id DESC LIMIT 1`, [order.id])
    ).rows;
    expect(rows[0].status).toBe('waiting');
    expect(rows[0].body).toContain(SHIPMENT.carrier);
    expect(rows[0].body).toContain(SHIPMENT.trackingCode);
  });

  it('saves no shipped e-mail when there is not enough stock to ship', async () => {
    const product = await newProduct(app, { stock: 1 });
    const order = await placedOrder(app, product.id, 2);
    const before = await emailCount(order.id);
    const refused = await app.post(`/api/orders/${order.id}/ship`, SHIPMENT);
    expect(refused.status).toBe(409);
    expect(refused.json.error.code).toBe('not_enough_stock');
    expect(await emailCount(order.id)).toBe(before);
  });

  it('saves no e-mail when a placed order is cancelled', async () => {
    const product = await newProduct(app);
    const order = await placedOrder(app, product.id);
    const before = await emailCount(order.id);
    expect((await app.post(`/api/orders/${order.id}/cancel`)).status).toBe(200);
    expect(await emailCount(order.id)).toBe(before);
  });

  it('saves no e-mail when a line is added to a draft', async () => {
    const product = await newProduct(app);
    const order = await newOrder(app);
    const added = await app.post(`/api/orders/${order.id}/lines`, { productId: product.id, quantity: 1 });
    expect(added.status).toBe(201);
    expect(await emailCount(order.id)).toBe(0);
  });
});

/** A customer and an order, inserted with SQL so that the outbox is tested on its own. */
async function insertOrder(pool: pg.Pool): Promise<number> {
  const customer = await pool.query(
    `INSERT INTO customers (name, email, address_line1, address_line2, city, postcode, country)
     VALUES ('Harbour Hardware', 'orders@harbour.example.com', '1 Quay Street', '', 'Portmouth', 'PM1 2AB', 'United Kingdom')
     RETURNING id`,
  );
  const order = await pool.query(`INSERT INTO orders (customer_id, note) VALUES ($1, '') RETURNING id`, [
    customer.rows[0].id,
  ]);
  return order.rows[0].id;
}

describe('the e-mail outbox table', () => {
  it('stores a new e-mail as waiting and refuses any other status', async () => {
    const db = await createTestDatabase();
    try {
      const orderId = await insertOrder(db.pool);
      const inserted = await db.pool.query(
        `INSERT INTO emails (order_id, to_address, subject, body) VALUES ($1, 'orders@harbour.example.com', 's', 'b')
         RETURNING status`,
        [orderId],
      );
      expect(inserted.rows[0].status).toBe('waiting');

      await expect(
        db.pool.query(
          `INSERT INTO emails (order_id, to_address, subject, body, status) VALUES ($1, 'x', 's', 'b', 'sent')`,
          [orderId],
        ),
      ).rejects.toThrow(/check constraint/);
    } finally {
      await db.drop();
    }
  });
});
