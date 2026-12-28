import type { Route } from '../http/router.js';
import { html, type Html } from '../web/html.js';
import { layout } from '../web/layout.js';
import { formatCents } from '../shared/text.js';
import { returnsCsv } from './csv.js';
import { returnsReport, stockReport, type ReturnsRow } from './store.js';

type Report = Awaited<ReturnType<typeof stockReport>>;

function returnsReportPage(rows: ReturnsRow[]): Html {
  return layout(
    'Returns report',
    html`<p><a class="button" href="/api/reports/returns.csv">Download as CSV</a></p>
      <div class="table">
        <table>
          <thead>
            <tr>
              <th>Code</th>
              <th>Name</th>
              <th class="number">Unopened</th>
              <th class="number">Damaged</th>
              <th class="number">Refunds</th>
            </tr>
          </thead>
          <tbody>
            ${rows.map(
              (row) => html`<tr>
                <td>${row.code}</td>
                <td class="name">${row.name}</td>
                <td class="number">${row.unopened}</td>
                <td class="number">${row.damaged}</td>
                <td class="number">${formatCents(row.refundCents)}</td>
              </tr>`,
            )}
          </tbody>
        </table>
      </div>`,
  );
}

function stockReportPage({ warehouses, rows }: Report): Html {
  const products = rows.length === 1 ? '1 product' : `${rows.length} products`;
  const outOfStock = rows.filter(({ total }) => total === 0).length;
  return layout(
    'Stock report',
    html`<p class="count">${products}, ${outOfStock} out of stock</p>
      <div class="table">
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
  {
    method: 'GET',
    path: '/reports/returns',
    handle: async ({ pool }) => ({ page: returnsReportPage(await returnsReport(pool)) }),
  },
  {
    method: 'GET',
    path: '/api/reports/returns.csv',
    handle: async ({ pool }) => ({
      text: returnsCsv(await returnsReport(pool)),
      contentType: 'text/csv; charset=utf-8',
      filename: 'returns-report.csv',
    }),
  },
];
