import type { Route } from '../http/router.js';
import { formWhole, readText, type Fields } from '../http/input.js';
import { invalid } from '../http/errors.js';
import { formatCents, formatListPrice, formatWeight, parseHundredths } from '../shared/text.js';
import { html, type Html } from '../web/html.js';
import { layout } from '../web/layout.js';
import { readBarcode } from './barcode.js';
import {
  addProduct,
  countProducts,
  findByBarcode,
  isLowStock,
  listProducts,
  listStock,
  readProduct,
  readStockCount,
  setStock,
  type Product,
} from './store.js';

/** The form takes the price in units and the tax rate in percent. */
function fromForm(fields: Fields): Fields {
  const priceCents = parseHundredths(String(fields.price ?? ''));
  const taxRate = parseHundredths(String(fields.taxRate ?? ''));
  if (Number.isNaN(priceCents)) throw invalid('Price must be an amount such as 12.50');
  if (Number.isNaN(taxRate)) throw invalid('Tax rate must be a percentage such as 20 or 5.5');
  return {
    ...fields,
    priceCents,
    taxRate,
    stock: formWhole(fields.stock),
    reorderLevel: formWhole(fields.reorderLevel),
    weightGrams: formWhole(fields.weightGrams),
  };
}

/** The search text of the query string `q`, trimmed; empty when there is none. */
function searchText(query: URLSearchParams): string {
  return readText({ q: query.get('q') ?? '' }, 'q', 'Search', { max: 200, optional: true });
}

/** `total` counts all products; `products` are those the search found. */
function productsPage(products: Product[], search: string, total: number): Html {
  const noun = total === 1 ? 'product' : 'products';
  const count = search ? `${products.length} of ${total} ${noun}` : `${total} ${noun}`;
  return layout(
    'Products',
    html`<form method="get" action="/products"><label>Search <input type="search" name="q" value="${search}" /></label> <button>Search</button></form>
      <p class="count">${count}</p>
      ${search && products.length === 0 ? html`<p>No products found for "${search}"</p>` : html`<div class="table">
        <table>
          <thead>
            <tr>
              <th>Code</th>
              <th>Name</th>
              <th>Place</th>
              <th class="number">Price</th>
              <th class="number">Tax</th>
              <th class="number">Stock</th>
              <th class="number">Available</th>
              <th class="number">Reorder level</th>
              <th class="number">Weight</th>
            </tr>
          </thead>
          <tbody>
            ${products.map(
              (product) => html`<tr>
                <td>${product.code}</td>
<<<<<<< 6aa27163189c14104830f4c34a47d6b83c35cef7
                <td class="name">${product.name}${product.cold ? html` Cold` : ''}${isLowStock(product) ? html` Low stock` : ''}</td>
=======
                <td class="name">${product.name}${isLowStock(product) ? html` Low stock` : ''}</td>
                <td>${product.place}</td>
>>>>>>> 3cf2dc124e8bad9c0bc85121d2276df8f4a11f2d
                <td class="number">${formatListPrice(product.priceCents)}</td>
                <td class="number">${formatCents(product.taxRate)}%</td>
                <td class="number">${product.stock}</td>
                <td class="number">${product.available}</td>
                <td class="number">${product.reorderLevel}</td>
                <td class="number">${formatWeight(product.weightGrams)}</td>
              </tr>`,
            )}
          </tbody>
        </table>
      </div>`}
      <h2>Add a product</h2>
      <form class="fields" method="post" action="/products">
        <label>Code <input name="code" required maxlength="40" /></label>
        <label>Barcode <input name="barcode" inputmode="numeric" /></label>
        <label>Name <input name="name" required maxlength="200" /></label>
        <label>Price <input name="price" required inputmode="decimal" /></label>
        <label>Tax rate (%) <input name="taxRate" required inputmode="decimal" value="20" /></label>
        <label>Stock <input name="stock" type="number" min="0" required /></label>
        <label>Reorder level <input name="reorderLevel" type="number" min="0" required value="0" /></label>
        <label>Weight (g) <input name="weightGrams" type="number" min="0" required value="0" /></label>
        <button>Add product</button>
      </form>`,
  );
}

export const productRoutes: Route[] = [
  {
    method: 'GET',
    path: '/api/products',
    handle: async ({ pool, query }) => ({ json: { products: await listProducts(pool, searchText(query)) } }),
  },
  {
    method: 'POST',
    path: '/api/products',
    handle: async ({ pool, fields }) => ({ status: 201, json: await addProduct(pool, readProduct(fields)) }),
  },
  {
    method: 'POST',
    path: '/api/products/scan',
    handle: async ({ pool, fields }) => {
      const barcode = readBarcode(fields);
      if (barcode === null) throw invalid('Barcode is required');
      return { json: await findByBarcode(pool, barcode) };
    },
  },
  {
    method: 'GET',
    path: '/api/products/:id/stock',
    handle: async ({ pool, id }) => ({ json: { stock: await listStock(pool, id) } }),
  },
  {
    method: 'POST',
    path: '/api/products/:id/stock',
    handle: async ({ pool, id, fields }) => {
      const { warehouseId, quantity } = readStockCount(fields);
      return { json: await setStock(pool, id, warehouseId, quantity) };
    },
  },
  {
    method: 'GET',
    path: '/products',
    handle: async ({ pool, query }) => {
      const search = searchText(query);
      // The list first, then the total: a product added in between can only raise the total.
      const products = await listProducts(pool, search);
      const total = search ? await countProducts(pool) : products.length;
      return { page: productsPage(products, search, total) };
    },
  },
  {
    method: 'POST',
    path: '/products',
    handle: async ({ pool, fields }) => {
      await addProduct(pool, readProduct(fromForm(fields)));
      return { redirect: '/products' };
    },
  },
];
