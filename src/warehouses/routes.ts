import type { Route } from '../http/router.js';
import { readTransfer } from '../transfers/input.js';
import { transferStock } from '../transfers/store.js';
import { fromTransferForm, warehousePage, warehousesPage } from './pages.js';
import {
  addWarehouse,
  getWarehouse,
  listWarehouseProducts,
  listWarehouses,
  listWarehousesInCity,
  readWarehouse,
} from './store.js';

export const warehouseRoutes: Route[] = [
  {
    method: 'GET',
    path: '/warehouses',
    handle: async ({ pool }) => ({ page: warehousesPage(await listWarehouses(pool)) }),
  },
  {
    method: 'GET',
    path: '/warehouses/:id',
    handle: async ({ pool, id }) => {
      const warehouse = await getWarehouse(pool, id);
      const products = await listWarehouseProducts(pool, id);
      const others = (await listWarehouses(pool)).filter((w) => w.id !== id);
      return { page: warehousePage(warehouse, products, others) };
    },
  },
  {
    method: 'POST',
    path: '/warehouses/:id/transfers',
    handle: async ({ pool, id, fields }) => {
      const transfer = readTransfer(fromTransferForm(id, fields));
      await getWarehouse(pool, transfer.fromWarehouseId);
      await getWarehouse(pool, transfer.toWarehouseId);
      await transferStock(pool, transfer);
      return { redirect: `/warehouses/${id}` };
    },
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
    handle: async ({ pool, query }) => {
      const city = (query.get('city') ?? '').trim();
      const warehouses = city ? await listWarehousesInCity(pool, city) : await listWarehouses(pool);
      return { json: { warehouses } };
    },
  },
  {
    method: 'GET',
    path: '/api/warehouses/:id',
    handle: async ({ pool, id }) => ({ json: await getWarehouse(pool, id) }),
  },
  {
    method: 'POST',
    path: '/api/warehouses',
    handle: async ({ pool, fields }) => ({ status: 201, json: await addWarehouse(pool, readWarehouse(fields)) }),
  },
];
