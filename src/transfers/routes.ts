import type { Route } from '../http/router.js';
import { readTransfer } from './input.js';
import { transferStock } from './store.js';

export const transferRoutes: Route[] = [
  {
    method: 'POST',
    path: '/api/transfers',
    handle: async ({ pool, fields }) => ({ status: 201, json: await transferStock(pool, readTransfer(fields)) }),
  },
];
