import { AppError } from '../http/errors.js';
import { readText } from '../http/input.js';
import type { Route } from '../http/router.js';
import { readTransfer } from '../transfers/input.js';
import { transferStock } from '../transfers/store.js';
import { fromTransferForm, warehousePage, warehousesPage } from './pages.js';
import {
  addWarehouse,
  countShippedOrders,
  getWarehouse,
  listWarehouseProducts,
  listWarehouses,
  listWarehousesByName,
  listWarehousesInCity,
  readWarehouse,
  updateWarehouse,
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
      const name = (query.get('name') ?? '').trim();
      let warehouses = city ? await listWarehousesInCity(pool, city) : await listWarehouses(pool);
      if (name) {
        const named = new Set((await listWarehousesByName(pool, name)).map((w) => w.id));
        warehouses = warehouses.filter((w) => named.has(w.id));
      }
      return { json: { warehouses } };
    },
  },
  {
    method: 'GET',
    path: '/api/warehouses/:id',
    handle: async ({ pool, id }) => ({ json: await getWarehouse(pool, id) }),
  },
  {
    method: 'GET',
    path: '/api/warehouses/:id/order-count',
    handle: async ({ pool, id }) => {
      await getWarehouse(pool, id);
      return { json: { count: await countShippedOrders(pool, id) } };
    },
  },
  {
    method: 'POST',
    path: '/api/warehouses',
    handle: async ({ pool, fields }) => ({ status: 201, json: await addWarehouse(pool, readWarehouse(fields)) }),
  },
  {
    method: 'PUT',
    path: '/api/warehouses/:id',
    handle: async ({ pool, id, fields, account }) => {
      if (account?.role !== 'admin') throw new AppError(403, 'not_allowed', 'Only an admin can change a warehouse');
      const city = readText(fields, 'city', 'City', { max: 100 });
      const phone = readText(fields, 'phone', 'Phone', { max: 40, optional: true });
      return { json: await updateWarehouse(pool, id, { city, phone }) };
    },
  },
];
