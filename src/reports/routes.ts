import type { Route } from '../http/router.js';
import { html, type Html } from '../web/html.js';
import { layout } from '../web/layout.js';
import { stockReport } from './store.js';

type Report = Awaited<ReturnType<typeof stockReport>>;

function stockReportPage({ warehouses, rows }: Report): Html {
  return layout(
    'Stock report',
    html`<div class="table">
        <table>
          <thead>
            <tr>
              <th>Code</th>
              <th>Name</th>
              ${warehouses.map((warehouse) => html`<th class="number">${warehouse.name}</th>`)}
              <th class="number">Total</th>
            </tr>
          </thead>
          <tbody>
            ${rows.map(
              (row) => html`<tr>
                <td>${row.code}</td>
                <td class="name">${row.name}${row.low ? html` Low stock` : ''}</td>
                ${row.quantities.map((quantity) => html`<td class="number">${quantity}</td>`)}
                <td class="number">${row.total}</td>
              </tr>`,
            )}
          </tbody>
        </table>
      </div>`,
  );
}

export const reportRoutes: Route[] = [
  {
    method: 'GET',
    path: '/reports/stock',
    handle: async ({ pool }) => ({ page: stockReportPage(await stockReport(pool)) }),
  },
];
