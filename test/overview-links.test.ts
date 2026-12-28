import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { startApp, type TestApp } from './helpers/app.js';
import { newOrder, newProduct, placedOrder, SHIPMENT } from './helpers/orders.js';

let app: TestApp;
beforeAll(async () => {
  app = await startApp();
  // Two drafts, one placed and one shipped order, so swapped links or numbers fail.
  const product = await newProduct(app);
  await newOrder(app);
  await newOrder(app);
  await placedOrder(app, product.id);
  const shipped = await placedOrder(app, product.id);
  expect((await app.post(`/api/orders/${shipped.id}/ship`, SHIPMENT)).json.status).toBe('shipped');
});
afterAll(() => app.stop());

describe.each([
  ['Draft orders', 'draft'],
  ['Orders to ship', 'placed'],
])('the "%s" link of the overview', (label, status) => {
  it(`opens the list with only ${status} orders`, async () => {
    expect((await app.get('/')).text).toContain(`<a href="/orders?status=${status}">${label}</a>`);
    const list = (await app.get(`/orders?status=${status}`)).text;
    const rows = list.split('<tbody>')[1].split('</tbody>')[0].split('<tr>').slice(1);
    expect(rows.length).toBeGreaterThan(0);
    // The fourth cell is the status; a placed order may also be marked Overdue.
    for (const row of rows) expect(row.split('<td')[4]).toMatch(new RegExp(`^>${status}( Overdue)?</td>`));
  });

  it(`shows the number of ${status} orders`, async () => {
    const result = await app.db.pool.query('SELECT count(*) FROM orders WHERE status = $1', [status]);
    const overview = (await app.get('/')).text;
    expect(overview).toMatch(new RegExp(`>${label}</a></dt>\\s*<dd>${result.rows[0].count}</dd>`));
  });
});
