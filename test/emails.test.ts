import type pg from 'pg';
import { describe, expect, it } from 'vitest';
import { placedEmail, shippedEmail } from '../src/orders/emails.js';
import type { Order } from '../src/orders/store.js';
import { createTestDatabase } from './helpers/database.js';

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
