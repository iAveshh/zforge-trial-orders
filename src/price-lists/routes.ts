import type { Route } from '../http/router.js';
import { priceListsPage } from './pages.js';
import { addPriceList, listPriceLists, readPrice, readPriceListName, setPrice } from './store.js';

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
    path: '/api/price-lists',
    handle: async ({ pool, fields }) => ({ status: 201, json: await addPriceList(pool, readPriceListName(fields)) }),
  },
  {
    method: 'POST',
    path: '/api/price-lists/:id/prices',
    handle: async ({ pool, id, fields }) => ({ json: await setPrice(pool, id, readPrice(fields)) }),
  },
];
