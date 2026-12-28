import { isCustomer } from '../accounts/access.js';
import type { Route } from '../http/router.js';
import { html } from './html.js';
import { layout } from './layout.js';

export const overviewRoutes: Route[] = [
  {
    method: 'GET',
    path: '/',
    customerAllowed: true,
    handle: async ({ pool, account }) => {
      // The overview counts the whole business; a customer has no overview and goes to its orders.
      if (isCustomer(account)) return { redirect: '/orders' };
      const counts = (
        await pool.query(
          `SELECT (SELECT count(*) FROM products) AS products,
             (SELECT count(*) FROM products p WHERE p.reorder_level > 0
                AND coalesce((SELECT sum(ps.quantity) FROM product_stock ps WHERE ps.product_id = p.id), 0) <= p.reorder_level) AS low_stock,
             (SELECT count(*) FROM customers) AS customers,
             (SELECT count(*) FROM orders WHERE status = 'draft') AS draft,
             (SELECT count(*) FROM orders WHERE status = 'placed') AS placed,
             (SELECT count(*) FROM invoices WHERE status = 'open') AS unpaid`,
        )
      ).rows[0];
      return {
        page: layout(
          'Overview',
          html`<dl>
            <dt><a href="/orders?status=draft">Draft orders</a></dt>
            <dd>${counts.draft}</dd>
            <dt><a href="/orders?status=placed">Orders to ship</a></dt>
            <dd>${counts.placed}</dd>
            <dt>Unpaid invoices</dt>
            <dd>${counts.unpaid}</dd>
            <dt><a href="/products">Products</a></dt>
            <dd>${counts.products}</dd>
            <dt><a href="/products">Low stock</a></dt>
            <dd>${counts.low_stock}</dd>
            <dt><a href="/customers">Customers</a></dt>
            <dd>${counts.customers}</dd>
          </dl>`,
        ),
      };
    },
  },
];
