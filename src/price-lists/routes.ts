import type { Route } from '../http/router.js';
import { listProducts } from '../products/store.js';
import { priceListPage, priceListsPage } from './pages.js';
import { addPriceList, getPriceList, listPriceLists, readPrice, readPriceListName, setPrice } from './store.js';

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
    method: 'GET',
    path: '/price-lists/:id',
    handle: async ({ pool, id }) => {
      const [list, products] = await Promise.all([getPriceList(pool, id), listProducts(pool)]);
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
];
