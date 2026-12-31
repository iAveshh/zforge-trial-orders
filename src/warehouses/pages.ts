import { formWhole, type Fields } from '../http/input.js';
import { html, type Html } from '../web/html.js';
import { layout } from '../web/layout.js';
import type { Warehouse, WarehouseProduct } from './store.js';

export function warehousesPage(warehouses: Warehouse[]): Html {
  const count = warehouses.length === 1 ? '1 warehouse' : `${warehouses.length} warehouses`;
  return layout(
    'Warehouses',
    html`<p class="count">${count}</p>
      <p>Click a name to see the stock of a warehouse.</p>
      <div class="table">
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

/**
 * The fields of a move from the warehouse page, with the source taken from the path. fromWarehouseId comes
 * last, so a posted value cannot override the path's id.
 */
export function fromTransferForm(warehouseId: number, fields: Fields): Fields {
  return {
    ...fields,
    productId: formWhole(fields.productId),
    toWarehouseId: formWhole(fields.toWarehouseId),
    quantity: formWhole(fields.quantity),
    fromWarehouseId: warehouseId,
  };
}

export function warehousePage(warehouse: Warehouse, products: WarehouseProduct[], others: Warehouse[]): Html {
  const movable = products.filter((p) => p.quantity > 0);
  const total = products.reduce((sum, p) => sum + p.quantity, 0);
  const count = total === 1 ? '1 piece' : `${total} pieces`;
  const hours = warehouse.hours === '' ? 'not given' : warehouse.hours;
  let move: Html;
  if (movable.length === 0) {
    move = html`<p>No product can be moved from this warehouse: none has a quantity above 0.</p>`;
  } else if (others.length === 0) {
    move = html`<p>There is no other warehouse to move pieces to.</p>`;
  } else {
    move = html`<h2>Move pieces</h2>
      <form class="fields" method="post" action="/warehouses/${warehouse.id}/transfers">
        <label>Product <select name="productId" required>
          ${movable.map((p) => html`<option value="${p.id}">${p.code} ${p.name}</option>`)}
        </select></label>
        <label>To warehouse <select name="toWarehouseId" required>
          ${others.map((o) => html`<option value="${o.id}">${o.name}</option>`)}
        </select></label>
        <label>Quantity <input name="quantity" type="number" min="1" max="1000000" required /></label>
        <button>Move pieces</button>
      </form>`;
  }
  return layout(
    warehouse.name,
    html`<p class="count">${count}</p>
      <p>Opening hours: ${hours}</p>
      <div class="table">
        <table>
          <thead><tr><th>Code</th><th>Name</th><th class="number">Quantity</th></tr></thead>
          <tbody>
            ${products.map(
              (p) =>
                html`<tr><td>${p.code}</td><td class="name">${p.name}</td><td class="number">${p.quantity}</td></tr>`,
            )}
          </tbody>
        </table>
      </div>
      ${move}`,
  );
}
