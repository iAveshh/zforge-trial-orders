import { currentViewer, isCustomer } from '../accounts/access.js';
import { html, type Html } from './html.js';

const STYLE = html`
  * { box-sizing: border-box; }
  body { margin: 0; font: 16px/1.45 system-ui, sans-serif; color: #1d2329; background: #fff; }
  header { border-bottom: 1px solid #d8dde3; padding: 0.6rem 1rem; }
  nav { display: flex; flex-wrap: wrap; gap: 0.4rem 1.2rem; max-width: 60rem; margin: 0 auto; }
  main { max-width: 60rem; margin: 0 auto; padding: 0 1rem 2rem; overflow-wrap: anywhere; }
  a { color: #0b5cad; }
  a.button { display: inline-block; padding: 0.4rem 0.7rem; border: 1px solid #767f89; border-radius: 4px; background: #f0f2f4; color: #1d2329; text-decoration: none; }
  .table { overflow-x: auto; }
  table { border-collapse: collapse; width: 100%; }
  th, td { text-align: left; padding: 0.4rem 0.6rem 0.4rem 0; border-bottom: 1px solid #e6e9ed; vertical-align: top; }
  th, td { overflow-wrap: normal; word-break: normal; }
  td.name { min-width: 9rem; overflow-wrap: anywhere; }
  td.number, th.number { text-align: right; white-space: nowrap; }
  form.fields { display: grid; gap: 0.6rem; max-width: 24rem; }
  label { display: grid; gap: 0.2rem; }
  input, select, textarea, button { font: inherit; padding: 0.4rem 0.5rem; max-width: 100%; }
  .actions { display: flex; flex-wrap: wrap; gap: 0.8rem; align-items: end; margin: 1rem 0; }
  dl { display: grid; grid-template-columns: max-content 1fr; gap: 0.2rem 1rem; }
  dd { margin: 0; }
  .warning { padding: 0.6rem 0.8rem; border: 2px solid #8a5a00; border-radius: 4px; background: #fff4d6; }
  @media (max-width: 30rem) {
    table { font-size: 0.85rem; }
    th, td { padding-right: 0.35rem; }
    td.name { min-width: 6rem; }
  }
`;

/** The navigation: the full one for admin and staff, and for a request with no viewer; "Orders" only for a customer. */
function navigation(): Html {
  const viewer = currentViewer();
  if (isCustomer(viewer)) return html`<nav><a href="/orders">Orders</a></nav>`;
  // The accounts page is for an admin only, so its link is shown to an admin only. The link sits on the Customers
  // line, so that a staff navigation has no extra whitespace where the link would be.
  const accounts = viewer?.role === 'admin' ? html`
            <a href="/admin/accounts">Accounts</a>` : '';
  return html`<nav>
            <a href="/">Overview</a>
            <a href="/orders">Orders</a>
            <a href="/products">Products</a>
            <a href="/warehouses">Warehouses</a>
            <a href="/reports/stock">Stock report</a>
            <a href="/reports/returns">Returns report</a>
            <a href="/price-lists">Price lists</a>
            <a href="/customers">Customers</a>${accounts}
          </nav>`;
}

export function layout(title: string, content: Html): Html {
  return html`<!doctype html>
    <html lang="en">
      <head>
        <meta charset="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <title>${title} - Order desk</title>
        <style>${STYLE}</style>
      </head>
      <body>
        <header>
          ${navigation()}
        </header>
        <main>
          <h1>${title}</h1>
          ${content}
        </main>
      </body>
    </html>`;
}

/** The error page; its message carries the error code in data-code, so a page answer names the same code as the API. */
export function errorPage(title: string, message: string, code: string): Html {
  // A customer has no overview, so the page offers no link to it.
  const back = isCustomer(currentViewer()) ? '' : html`<p><a href="/">Go to the overview</a></p>`;
  return layout(title, html`<p data-code="${code}">${message}</p>${back}`);
}
