import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { startApp, type TestApp } from './helpers/app.js';
import { CUSTOMER } from './helpers/fixtures.js';
import { newOrder } from './helpers/orders.js';

describe('the e-mails on the order page', () => {
  let app: TestApp;

  beforeAll(async () => {
    app = await startApp();
  });

  afterAll(() => app.stop());

  /** An e-mail of the order, inserted with SQL, with the given subject and status. */
  async function addEmail(orderId: number, subject: string, status: string): Promise<number> {
    const result = await app.db.pool.query(
      `INSERT INTO emails (order_id, to_address, subject, body, status)
       VALUES ($1, $2, $3, 'body text', $4) RETURNING id`,
      [orderId, CUSTOMER.email, subject, status],
    );
    return result.rows[0].id;
  }

  it('shows "No e-mails" for an order with no e-mails', async () => {
    const order = await newOrder(app);
    const response = await app.get(`/orders/${order.id}`);
    expect(response.status).toBe(200);
    expect(response.text).toContain('No e-mails');
  });

  it('lists the e-mails of this order only, oldest first, with subject, recipient and status', async () => {
    const order = await newOrder(app);
    const other = await newOrder(app);
    await addEmail(order.id, 'Subject first e-mail', 'sent');
    await addEmail(other.id, 'Subject of another order', 'waiting');
    await addEmail(order.id, 'Subject second e-mail', 'failed');

    const text = (await app.get(`/orders/${order.id}`)).text;
    expect(text).toContain('Subject first e-mail');
    expect(text).toContain('Subject second e-mail');
    expect(text).not.toContain('Subject of another order');
    expect(text.indexOf('Subject first e-mail')).toBeLessThan(text.indexOf('Subject second e-mail'));
    expect(text).toContain(CUSTOMER.email);
    expect(text).not.toContain('No e-mails');
  });

  it('gives a Resend button only to sent and failed e-mails, and the button posts to the resend form', async () => {
    const order = await newOrder(app);
    const sent = await addEmail(order.id, 'Button sent', 'sent');
    const failed = await addEmail(order.id, 'Button failed', 'failed');
    const waiting = await addEmail(order.id, 'Button waiting', 'waiting');

    const text = (await app.get(`/orders/${order.id}`)).text;
    expect(text).toContain(`action="/emails/${sent}/resend"`);
    expect(text).toContain(`action="/emails/${failed}/resend"`);
    expect(text).not.toContain(`action="/emails/${waiting}/resend"`);
    expect(text).toContain('<button>Resend</button>');
    expect(text.match(/action="\/emails\/\d+\/resend"/g)).toHaveLength(2);
  });

  it('resends a failed e-mail from the page: it redirects to the order and shows the e-mail waiting', async () => {
    const order = await newOrder(app);
    const id = await addEmail(order.id, 'Resend from the page', 'failed');

    const posted = await app.form(`/emails/${id}/resend`);
    expect(posted.status).toBe(303);
    expect(posted.location).toBe(`/orders/${order.id}`);

    const text = (await app.get(posted.location)).text;
    expect(text).toContain('Resend from the page');
    expect(text).toContain('waiting');
    expect(text).not.toContain(`action="/emails/${id}/resend"`);
  });
});
