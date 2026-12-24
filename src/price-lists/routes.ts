import type { Route } from '../http/router.js';
import { importPrices, readImportCsv } from './import.js';
import { addPriceList, listPriceLists, readPrice, readPriceListName, requirePriceList, setPrice } from './store.js';

export const priceListRoutes: Route[] = [
  {
    method: 'GET',
    path: '/api/price-lists',
    handle: async ({ pool }) => ({ json: { priceLists: await listPriceLists(pool) } }),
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
