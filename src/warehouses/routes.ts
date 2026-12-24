import type { Route } from '../http/router.js';
import { addWarehouse, listWarehouses, readWarehouse } from './store.js';

export const warehouseRoutes: Route[] = [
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
