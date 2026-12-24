import type { Route } from '../http/router.js';
import { html } from './html.js';
import { layout } from './layout.js';

export const overviewRoutes: Route[] = [
  {
    method: 'GET',
    path: '/',
    handle: async ({ pool }) => {
      const counts = (
        await pool.query(
          'SELECT (SELECT count(*) FROM products) AS products, (SELECT count(*) FROM customers) AS customers',
        )
      ).rows[0];
      return {
        page: layout(
          'Overview',
          html`<dl>
            <dt><a href="/products">Products</a></dt>
            <dd>${counts.products}</dd>
            <dt><a href="/customers">Customers</a></dt>
            <dd>${counts.customers}</dd>
          </dl>`,
        ),
      };
    },
  },
];
