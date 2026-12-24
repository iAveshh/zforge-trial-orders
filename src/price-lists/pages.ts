import { html, type Html } from '../web/html.js';
import { layout } from '../web/layout.js';
import type { PriceList } from './store.js';

/** The price lists, each linked to its page, with a form to add one. */
export function priceListsPage(lists: PriceList[]): Html {
  return layout(
    'Price lists',
    html`${lists.length === 0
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
