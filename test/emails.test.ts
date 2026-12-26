import type pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { placedEmail, shippedEmail } from '../src/orders/emails.js';
import { listEmailsOfOrder, resendEmail } from '../src/emails/store.js';
import { placeOrder, shipOrder, type Order } from '../src/orders/store.js';
import { send } from './helpers/access.js';
import { adminSession, startApp, type TestApp } from './helpers/app.js';
import { createTestDatabase } from './helpers/database.js';
import { CUSTOMER } from './helpers/fixtures.js';
import { newOrder, newProduct, placedOrder, SHIPMENT, warehouseIdNamed } from './helpers/orders.js';

const ORDER: Order = {
  id: 42,
  customerId: 7,
  customerName: 'Harbour Hardware',
  status: 'shipped',
  deliveryDate: '2026-12-28',
  note: '',
  discountCode: null,
  createdAt: new Date('2026-12-24T09:00:00Z'),
  placedAt: new Date('2026-12-24T09:05:00Z'),
  source: 'phone',
  warehouseId: null,
  warehouseName: null,
  deliveryNote: null,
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
    const product = await newProduct(app, { stock: 2 });
    const order = await placedOrder(app, product.id, 2);
    const main = await warehouseIdNamed(app.db.pool, 'Main');
    await app.post(`/api/products/${product.id}/stock`, { warehouseId: main, quantity: 1 });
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
    expect((await send(app, 'POST', `/api/orders/${order.id}/cancel`, await adminSession(app))).status).toBe(200);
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

/** An order with one line and enough stock, inserted with SQL. */
async function insertLinedOrder(pool: pg.Pool): Promise<{ orderId: number; productId: number }> {
  const orderId = await insertOrder(pool);
  const product = await pool.query(
    `INSERT INTO products (code, name, price_cents, tax_rate, stock, reorder_level, weight_grams)
     VALUES ('ATOM-1', 'Atomic widget', 1000, 2000, 5, 1, 100) RETURNING id`,
  );
  const productId = product.rows[0].id;
  await pool.query(
    `INSERT INTO product_stock (product_id, warehouse_id, quantity)
     SELECT $1, id, 5 FROM warehouses WHERE lower(name) = 'main'`,
    [productId],
  );
  await pool.query(
    `INSERT INTO order_lines (order_id, product_id, quantity, unit_price_cents, tax_rate) VALUES ($1, $2, 1, 1000, 2000)`,
    [orderId, productId],
  );
  return { orderId, productId };
}

/** Every insert into emails fails. Installed only in a test database of its own. */
async function failEveryEmail(pool: pg.Pool): Promise<void> {
  await pool.query(
    `CREATE FUNCTION fail_email() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'forced e-mail failure'; END $$`,
  );
  await pool.query('CREATE TRIGGER fail_email BEFORE INSERT ON emails FOR EACH ROW EXECUTE FUNCTION fail_email()');
}

async function stockOfProduct(pool: pg.Pool, productId: number): Promise<number> {
  return (await pool.query('SELECT coalesce(sum(quantity), 0)::int AS stock FROM product_stock WHERE product_id = $1', [productId])).rows[0].stock;
}

describe('GET /api/emails', () => {
  let app: TestApp;

  beforeAll(async () => {
    app = await startApp();
  });

  afterAll(() => app.stop());

  it('returns an empty list before any order is placed', async () => {
    const response = await app.get('/api/emails');
    expect(response.status).toBe(200);
    expect(response.json).toEqual({ emails: [] });
  });

  it('returns the e-mails newest first, with exactly the documented keys', async () => {
    const product = await newProduct(app);
    const first = await placedOrder(app, product.id);
    const second = await placedOrder(app, product.id);
    const response = await app.get('/api/emails');
    expect(response.status).toBe(200);
    const { emails } = response.json;
    expect(emails).toHaveLength(2);
    expect(emails[0].orderId).toBe(second.id);
    expect(emails[1].orderId).toBe(first.id);
    expect(emails[0].id).toBeGreaterThan(emails[1].id);
    for (const email of emails) {
      expect(Object.keys(email).sort()).toEqual(['body', 'id', 'orderId', 'status', 'subject', 'to']);
      expect(email.to).toBe(CUSTOMER.email);
      expect(email.status).toBe('waiting');
    }
  });
});

describe('the e-mail and its order change are saved together or not at all', () => {
  it('rolls back the placing when the e-mail cannot be saved', async () => {
    const db = await createTestDatabase();
    try {
      const { orderId, productId } = await insertLinedOrder(db.pool);
      // The setup works without the fault: place once, then return the order to draft.
      await placeOrder(db.pool, orderId);
      await db.pool.query(`UPDATE orders SET status = 'draft', placed_at = NULL, delivery_date = NULL WHERE id = $1`, [
        orderId,
      ]);
      await db.pool.query('DELETE FROM emails WHERE order_id = $1', [orderId]);
      const stock = await stockOfProduct(db.pool, productId);

      await failEveryEmail(db.pool);
      await expect(placeOrder(db.pool, orderId)).rejects.toThrow('forced e-mail failure');

      const row = (await db.pool.query('SELECT status, placed_at FROM orders WHERE id = $1', [orderId])).rows[0];
      expect(row.status).toBe('draft');
      expect(row.placed_at).toBeNull();
      expect(await stockOfProduct(db.pool, productId)).toBe(stock);
    } finally {
      await db.drop();
    }
  });

  it('rolls back the shipping, the stock and the shipment when the e-mail cannot be saved', async () => {
    const db = await createTestDatabase();
    try {
      const { orderId, productId } = await insertLinedOrder(db.pool);
      await placeOrder(db.pool, orderId);
      const stock = await stockOfProduct(db.pool, productId);

      await failEveryEmail(db.pool);
      await expect(shipOrder(db.pool, orderId, 'Northern Freight', 'NF-000123')).rejects.toThrow(
        'forced e-mail failure',
      );

      const row = (await db.pool.query('SELECT status FROM orders WHERE id = $1', [orderId])).rows[0];
      expect(row.status).toBe('placed');
      expect(await stockOfProduct(db.pool, productId)).toBe(stock);
      const shipments = (
        await db.pool.query('SELECT count(*)::int AS n FROM shipments WHERE order_id = $1', [orderId])
      ).rows[0];
      expect(shipments.n).toBe(0);
    } finally {
      await db.drop();
    }
  });
});

describe('the e-mail store: list by order and resend', () => {
  /** An e-mail of the order, with the given status, inserted with SQL. */
  async function insertEmailRow(pool: pg.Pool, orderId: number, subject: string, status: string): Promise<number> {
    const result = await pool.query(
      `INSERT INTO emails (order_id, to_address, subject, body, status)
       VALUES ($1, 'orders@harbour.example.com', $2, 'the body', $3) RETURNING id`,
      [orderId, subject, status],
    );
    return result.rows[0].id;
  }

  it('lists only the e-mails of the given order, oldest first, with the documented fields', async () => {
    const db = await createTestDatabase();
    try {
      const orderId = await insertOrder(db.pool);
      const otherId = await insertOrder(db.pool);
      const first = await insertEmailRow(db.pool, orderId, 'first', 'sent');
      await insertEmailRow(db.pool, otherId, 'other order', 'waiting');
      const second = await insertEmailRow(db.pool, orderId, 'second', 'failed');

      const listed = await listEmailsOfOrder(db.pool, orderId);
      expect(listed.map((email) => email.id)).toEqual([first, second]);
      for (const email of listed) {
        expect(Object.keys(email).sort()).toEqual(['body', 'id', 'orderId', 'status', 'subject', 'to']);
        expect(email.orderId).toBe(orderId);
        expect(email.to).toBe('orders@harbour.example.com');
      }
      expect(listed.map((email) => email.status)).toEqual(['sent', 'failed']);
    } finally {
      await db.drop();
    }
  });

  it('lists nothing for an order with no e-mails', async () => {
    const db = await createTestDatabase();
    try {
      expect(await listEmailsOfOrder(db.pool, await insertOrder(db.pool))).toEqual([]);
    } finally {
      await db.drop();
    }
  });

  it.each(['sent', 'failed'])('resends a %s e-mail: it becomes waiting and keeps its subject and body', async (status) => {
    const db = await createTestDatabase();
    try {
      const orderId = await insertOrder(db.pool);
      const id = await insertEmailRow(db.pool, orderId, 'the subject', status);

      const resent = await resendEmail(db.pool, id);
      expect(resent).toEqual({
        id,
        orderId,
        to: 'orders@harbour.example.com',
        subject: 'the subject',
        body: 'the body',
        status: 'waiting',
      });
      const stored = (await db.pool.query('SELECT status FROM emails WHERE id = $1', [id])).rows[0];
      expect(stored.status).toBe('waiting');
    } finally {
      await db.drop();
    }
  });

  it('refuses to resend a waiting e-mail and leaves it unchanged', async () => {
    const db = await createTestDatabase();
    try {
      const orderId = await insertOrder(db.pool);
      const id = await insertEmailRow(db.pool, orderId, 'the subject', 'waiting');

      await expect(resendEmail(db.pool, id)).rejects.toMatchObject({ status: 409, code: 'wrong_status' });
      const stored = (await db.pool.query('SELECT status FROM emails WHERE id = $1', [id])).rows[0];
      expect(stored.status).toBe('waiting');
    } finally {
      await db.drop();
    }
  });

  it('reports not_found for an e-mail that does not exist', async () => {
    const db = await createTestDatabase();
    try {
      await expect(resendEmail(db.pool, 999999)).rejects.toMatchObject({ status: 404, code: 'not_found' });
    } finally {
      await db.drop();
    }
  });
});

describe('POST /api/emails/:id/resend', () => {
  let app: TestApp;

  beforeAll(async () => {
    app = await startApp();
  });

  afterAll(() => app.stop());

  /** An e-mail of a new order, inserted with SQL, with the given status. */
  async function emailWithStatus(status: string): Promise<{ id: number; orderId: number }> {
    const orderId = await insertOrder(app.db.pool);
    const result = await app.db.pool.query(
      `INSERT INTO emails (order_id, to_address, subject, body, status)
       VALUES ($1, 'orders@harbour.example.com', 'the subject', 'the body', $2) RETURNING id`,
      [orderId, status],
    );
    return { id: result.rows[0].id, orderId };
  }

  async function storedStatus(id: number): Promise<string> {
    return (await app.db.pool.query('SELECT status FROM emails WHERE id = $1', [id])).rows[0].status;
  }

  it('resends a sent e-mail: 200 with the e-mail, now waiting', async () => {
    const { id, orderId } = await emailWithStatus('sent');
    const response = await app.post(`/api/emails/${id}/resend`);
    expect(response.status).toBe(200);
    expect(response.json).toEqual({
      id,
      orderId,
      to: 'orders@harbour.example.com',
      subject: 'the subject',
      body: 'the body',
      status: 'waiting',
    });
    expect(await storedStatus(id)).toBe('waiting');
  });

  it('resends a failed e-mail', async () => {
    const { id } = await emailWithStatus('failed');
    expect((await app.post(`/api/emails/${id}/resend`)).status).toBe(200);
    expect(await storedStatus(id)).toBe('waiting');
  });

  it('answers 409 wrong_status for a waiting e-mail and leaves it unchanged', async () => {
    const { id } = await emailWithStatus('waiting');
    const response = await app.post(`/api/emails/${id}/resend`);
    expect(response.status).toBe(409);
    expect(response.json.error.code).toBe('wrong_status');
    expect(await storedStatus(id)).toBe('waiting');
  });

  it('answers 404 not_found for an e-mail that does not exist', async () => {
    const response = await app.post('/api/emails/999999/resend');
    expect(response.status).toBe(404);
    expect(response.json.error.code).toBe('not_found');
  });

  it('answers 404 not_found for an id of 0', async () => {
    const response = await app.post('/api/emails/0/resend');
    expect(response.status).toBe(404);
    expect(response.json.error.code).toBe('not_found');
  });

  it('refuses a request from another site with foreign_origin and changes nothing', async () => {
    const { id } = await emailWithStatus('sent');
    const response = await fetch(`${app.base}/api/emails/${id}/resend`, {
      method: 'POST',
      headers: { origin: 'https://elsewhere.example', 'content-type': 'application/json' },
      body: '{}',
    });
    expect(response.status).toBe(403);
    expect((await response.json()).error.code).toBe('foreign_origin');
    expect(await storedStatus(id)).toBe('sent');
  });
});

describe('POST /emails/:id/resend (form)', () => {
  let app: TestApp;

  beforeAll(async () => {
    app = await startApp();
  });

  afterAll(() => app.stop());

  async function emailWithStatus(status: string): Promise<{ id: number; orderId: number }> {
    const orderId = await insertOrder(app.db.pool);
    const result = await app.db.pool.query(
      `INSERT INTO emails (order_id, to_address, subject, body, status)
       VALUES ($1, 'orders@harbour.example.com', 'the subject', 'the body', $2) RETURNING id`,
      [orderId, status],
    );
    return { id: result.rows[0].id, orderId };
  }

  it('resends a failed e-mail and redirects to its order', async () => {
    const { id, orderId } = await emailWithStatus('failed');
    const response = await app.form(`/emails/${id}/resend`);
    expect(response.status).toBe(303);
    expect(response.location).toBe(`/orders/${orderId}`);
    const stored = (await app.db.pool.query('SELECT status FROM emails WHERE id = $1', [id])).rows[0];
    expect(stored.status).toBe('waiting');
  });

  it('answers a waiting e-mail with the same 409 wrong_status error as the API', async () => {
    const { id } = await emailWithStatus('waiting');
    const response = await app.form(`/emails/${id}/resend`);
    expect(response.status).toBe(409);
    expect(response.text).toContain('E-mail is waiting and needs no resend');
  });

  it('answers a missing e-mail with the not-found page', async () => {
    const response = await app.form('/emails/999999/resend');
    expect(response.status).toBe(404);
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
  it('stores a new e-mail as waiting and accepts sent and failed, but refuses any other status', async () => {
    const db = await createTestDatabase();
    try {
      const orderId = await insertOrder(db.pool);
      const inserted = await db.pool.query(
        `INSERT INTO emails (order_id, to_address, subject, body) VALUES ($1, 'orders@harbour.example.com', 's', 'b')
         RETURNING status`,
        [orderId],
      );
      expect(inserted.rows[0].status).toBe('waiting');

      for (const status of ['sent', 'failed']) {
        await db.pool.query(
          `INSERT INTO emails (order_id, to_address, subject, body, status) VALUES ($1, 'x', 's', 'b', $2)`,
          [orderId, status],
        );
      }

      await expect(
        db.pool.query(
          `INSERT INTO emails (order_id, to_address, subject, body, status) VALUES ($1, 'x', 's', 'b', 'bogus')`,
          [orderId],
        ),
      ).rejects.toThrow(/check constraint/);
    } finally {
      await db.drop();
    }
  });
});
