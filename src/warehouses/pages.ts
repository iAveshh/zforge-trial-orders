import { html, type Html } from '../web/html.js';
import { layout } from '../web/layout.js';
import type { Warehouse } from './store.js';

export function warehousesPage(warehouses: Warehouse[]): Html {
  return layout(
    'Warehouses',
    html`<div class="table">
        <table>
          <thead><tr><th>Name</th><th>City</th></tr></thead>
          <tbody>
            ${warehouses.map(
              (w) => html`<tr><td class="name"><a href="/warehouses/${w.id}">${w.name}</a></td><td>${w.city}</td></tr>`,
            )}
          </tbody>
        </table>
      </div>
      <h2>Add a warehouse</h2>
      <form class="fields" method="post" action="/warehouses">
        <label>Name <input name="name" required maxlength="100" /></label>
        <label>City <input name="city" required maxlength="100" /></label>
        <button>Add a warehouse</button>
      </form>`,
  );
}
