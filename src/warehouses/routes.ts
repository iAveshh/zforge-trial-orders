import type { Route } from '../http/router.js';
import { warehousesPage } from './pages.js';
import { addWarehouse, listWarehouses, readWarehouse } from './store.js';

export const warehouseRoutes: Route[] = [
  {
    method: 'GET',
    path: '/warehouses',
    handle: async ({ pool }) => ({ page: warehousesPage(await listWarehouses(pool)) }),
  },
  {
    method: 'POST',
    path: '/warehouses',
    handle: async ({ pool, fields }) => {
      await addWarehouse(pool, readWarehouse(fields));
      return { redirect: '/warehouses' };
    },
  },
  {
    method: 'GET',
    path: '/api/warehouses',
    handle: async ({ pool }) => ({ json: { warehouses: await listWarehouses(pool) } }),
  },
  {
    method: 'POST',
    path: '/api/warehouses',
    handle: async ({ pool, fields }) => ({ status: 201, json: await addWarehouse(pool, readWarehouse(fields)) }),
  },
];
