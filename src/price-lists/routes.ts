import { invalid } from '../http/errors.js';
import { formWhole, MAX_ID, readWhole, type Fields } from '../http/input.js';
import type { Route } from '../http/router.js';
import { listProducts } from '../products/store.js';
import { parseHundredths } from '../shared/text.js';
import { importPrices, readImportCsv } from './import.js';
import { priceListPage, priceListsPage } from './pages.js';
import {
  addPriceList,
  getPriceList,
  listPriceLists,
  readPrice,
  readPriceListName,
  requirePriceList,
  setPrice,
} from './store.js';

/** The form takes the price in units with at most two decimals, and the product as its id. */
function readFormPrice(fields: Fields): { productId: number; priceCents: number } {
  const priceCents = parseHundredths(String(fields.price ?? ''));
  if (Number.isNaN(priceCents)) throw invalid('Price must be an amount such as 5.90');
  if (priceCents > 10_000_000) throw invalid('Price must be at most 100000.00');
  const productId = readWhole({ productId: formWhole(fields.productId) }, 'productId', 'Product', {
    min: 1,
    max: MAX_ID,
  });
  return { productId, priceCents };
}

export const priceListRoutes: Route[] = [
  {
    method: 'GET',
    path: '/api/price-lists',
    handle: async ({ pool }) => ({ json: { priceLists: await listPriceLists(pool) } }),
  },
  {
    method: 'GET',
    path: '/price-lists',
    handle: async ({ pool }) => ({ page: priceListsPage(await listPriceLists(pool)) }),
  },
  {
    method: 'POST',
    path: '/price-lists',
    handle: async ({ pool, fields }) => {
      await addPriceList(pool, readPriceListName(fields));
      return { redirect: '/price-lists' };
    },
  },
  {
    method: 'POST',
    path: '/price-lists/:id/prices',
    handle: async ({ pool, id, fields }) => {
      await setPrice(pool, id, readFormPrice(fields));
      return { redirect: `/price-lists/${id}` };
    },
  },
  {
    method: 'GET',
    path: '/price-lists/:id',
    handle: async ({ pool, id }) => {
      const [list, products] = await Promise.all([getPriceList(pool, id), listProducts(pool, '', 'code')]);
      return { page: priceListPage(list, products) };
    },
  },
  {
    method: 'POST',
    path: '/api/price-lists',
    handle: async ({ pool, fields }) => ({ status: 201, json: await addPriceList(pool, readPriceListName(fields)) }),
  },
  {
    method: 'POST',
    path: '/api/price-lists/:id/prices',
    handle: async ({ pool, id, fields }) => ({ json: await setPrice(pool, id, readPrice(fields)) }),
  },
  {
    method: 'POST',
    path: '/api/price-lists/:id/import',
    handle: async ({ pool, id, fields }) => {
      // The list is checked before the file is read, so an unknown list answers 404 whatever the file.
      await requirePriceList(pool, id);
      return { json: await importPrices(pool, id, readImportCsv(fields)) };
    },
  },
];
