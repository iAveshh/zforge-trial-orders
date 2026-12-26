import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { send, setupWorld, stopWorld, UNKNOWN_ID, type World } from './helpers/access.js';

/** The navigation a customer sees, as the layout writes it: the Orders link only. */
const CUSTOMER_NAV = '<nav><a href="/orders">Orders</a></nav>';

describe('the customer view of the pages (criteria 5 and 8)', () => {
  let world: World;

  beforeAll(async () => {
    world = await setupWorld();
  });

  afterAll(async () => {
    await stopWorld(world);
  });

  /** The page has no form, no button of an action, no product list and no e-mail section. */
  function expectNoActions(text: string, label: string) {
    expect(text, label).not.toContain('method="post"');
    expect(text, label).not.toContain('<form');
    expect(text, label).not.toContain('<button');
    expect(text, label).not.toContain('Pay back');
    expect(text, label).not.toContain('Record a return');
    expect(text, label).not.toContain('name="productId"');
    expect(text, label).not.toContain('<h2>E-mails</h2>');
    expect(text, label).not.toContain('Resend');
  }

  it('redirects a customer’s overview to its orders (criterion 8)', async () => {
    const answer = await send(world.app, 'GET', '/', world.a.token);
    expect(answer.status).toBe(303);
    expect(answer.location).toBe('/orders');
  });

  it('shows the orders list with no New order link and no form', async () => {
    const { app, a, b } = world;
    const answer = await send(app, 'GET', '/orders', a.token);
    expect(answer.status).toBe(200);
    expect(answer.text).not.toContain('New order');
    // The list's only form is the customer search (a GET form, one button); it has no action form.
    expect(answer.text).not.toContain('method="post"');
    expect(answer.text.match(/<form/g)).toHaveLength(1);
    expect(answer.text).toContain('<form method="get" action="/orders">');
    expect(answer.text.match(/<button/g)).toHaveLength(1);
    expect(answer.text).not.toContain('Pay back');
    expect(answer.text).not.toContain('Record a return');
    expect(answer.text).not.toContain('<h2>E-mails</h2>');
    expect(answer.text).not.toContain('Resend');
    expect(answer.text).not.toContain('name="productId"');
    expect(answer.text).toContain(`href="/orders/${a.shipped}"`);
    expect(answer.text).not.toContain(`href="/orders/${b.shipped}"`);
    expect(answer.text).toContain('<th class="number">Lines</th>');
    expect(answer.text).toContain(CUSTOMER_NAV);
  });

  it('shows each of its orders with no action, no product list and no e-mail section, and keeps the warehouse', async () => {
    const { app, a } = world;
    for (const [label, id] of [
      ['draft', a.draft],
      ['placed', a.placed],
      ['shipped with a return', a.shipped],
      ['invoiced', a.invoiced],
    ] as const) {
      const answer = await send(app, 'GET', `/orders/${id}`, a.token);
      expect(answer.status, label).toBe(200);
      expectNoActions(answer.text, label);
      expect(answer.text, label).toContain('<dt>Warehouse</dt>');
      expect(answer.text, label).toContain(CUSTOMER_NAV);
    }
  });

  it('shows the warehouse name of a placed order to the customer', async () => {
    const { app, a } = world;
    const { rows } = await app.db.pool.query(
      'SELECT w.name FROM orders o JOIN warehouses w ON w.id = o.warehouse_id WHERE o.id = $1',
      [a.placed],
    );
    const answer = await send(app, 'GET', `/orders/${a.placed}`, a.token);
    expect(answer.text).toContain(rows[0].name);
  });

  it('shows the open invoice with no pay form and no pay button', async () => {
    const { app, a } = world;
    const answer = await send(app, 'GET', `/invoices/${a.invoice}`, a.token);
    expect(answer.status).toBe(200);
    expectNoActions(answer.text, 'invoice');
    expect(answer.text).toContain('<dd>Harbour Hardware<br>1 Quay Street<br>Portmouth PM1 2AB<br>United Kingdom</dd>');
    expect(answer.text).not.toContain('Card token');
    expect(answer.text).not.toMatch(/<button>Pay/);
    expect(answer.text).toContain(CUSTOMER_NAV);
  });

  it('shows the return print with no form', async () => {
    const { app, a } = world;
    const answer = await send(app, 'GET', `/returns/${a.ret}/print`, a.token);
    expect(answer.status).toBe(200);
    expect(answer.text).not.toContain('<form');
    expect(answer.text).not.toContain('method="post"');
  });

  it('shows the navigation of its own pages and of an error page with the Orders link only, and no overview link', async () => {
    const { app, a, b } = world;
    const error = await send(app, 'GET', `/orders/${b.shipped}`, a.token);
    expect(error.status).toBe(404);
    expect(error.text).toContain(CUSTOMER_NAV);
    expect(error.text).not.toContain('Go to the overview');
    expect(error.text).not.toContain('href="/"');
    for (const other of ['/products', '/customers', '/warehouses', '/price-lists', '/reports/stock']) {
      expect(error.text, other).not.toContain(`href="${other}"`);
    }
    const unknown = await send(app, 'GET', `/invoices/${UNKNOWN_ID}`, a.token);
    expect(unknown.text).not.toContain('Go to the overview');
  });

  it('shows admin the full navigation, the New order link and the overview link on an error page', async () => {
    const { app } = world;
    const list = await app.get('/orders');
    expect(list.text).toContain('New order');
    expect(list.text).toContain('<a href="/">Overview</a>');
    const error = await app.get(`/orders/${UNKNOWN_ID}`);
    expect(error.status).toBe(404);
    expect(error.text).toContain('Go to the overview');
  });
});
