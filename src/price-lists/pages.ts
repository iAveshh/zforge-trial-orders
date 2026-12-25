import type { Product } from '../products/store.js';
import { formatCents } from '../shared/text.js';
import { html, type Html } from '../web/html.js';
import { layout } from '../web/layout.js';
import type { PriceList } from './store.js';

/** One list: its code and name, and every product with its normal price and its price on the list. */
export function priceListPage(list: PriceList, products: Product[]): Html {
  const onList = new Map(list.prices.map((price) => [price.productId, price.priceCents]));
  return layout(
    list.name,
    html`<p>Price list ${list.id}</p>
      <div class="table">
        <table>
          <thead>
            <tr>
              <th>Code</th>
              <th>Name</th>
              <th class="number">Normal price</th>
              <th class="number">List price</th>
            </tr>
          </thead>
          <tbody>
            ${products.map((product) => {
              const listPrice = onList.get(product.id);
              return html`<tr>
                <td>${product.code}</td>
                <td class="name">${product.name}</td>
                <td class="number">${formatCents(product.priceCents)}</td>
                <td class="number">${listPrice === undefined ? '-' : formatCents(listPrice)}</td>
              </tr>`;
            })}
          </tbody>
        </table>
      </div>
      <h2>Set a price</h2>
      <form method="post" action="/price-lists/${list.id}/prices">
        <label>Product
          <select name="productId">
            ${products.map((product) => html`<option value="${product.id}">${product.code} ${product.name}</option>`)}
          </select>
        </label>
        <label>Price <input name="price" required inputmode="decimal" placeholder="5.90" /></label>
        <button>Set price</button>
      </form>`,
  );
}

/** The price lists, each linked to its page, with a form to add one. */
export function priceListsPage(lists: PriceList[]): Html {
  return layout(
    'Price lists',
    html`<p>${lists.length} price list${lists.length === 1 ? '' : 's'}</p>
      ${lists.length === 0
        ? html`<p>There are no price lists yet.</p>`
        : html`<div class="table">
            <table>
              <thead>
                <tr>
                  <th>Name</th>
                  <th class="number">Prices</th>
                </tr>
              </thead>
              <tbody>
                ${lists.map(
                  (list) => html`<tr>
                    <td class="name"><a href="/price-lists/${list.id}">${list.name}</a></td>
                    <td class="number">${list.prices.length}</td>
                  </tr>`,
                )}
              </tbody>
            </table>
          </div>`}
      <h2>Add a price list</h2>
      <form class="fields" method="post" action="/price-lists">
        <label>Name <input name="name" required maxlength="200" /></label>
        <button>Add price list</button>
      </form>`,
  );
}
