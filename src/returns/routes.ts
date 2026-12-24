import type { Fields } from '../http/input.js';
import type { Context, Route } from '../http/router.js';
import { readReturn } from './input.js';
import { recordReturn } from './store.js';

function record({ pool, id, fields }: Context, read: Fields = fields) {
  const { state, lines } = readReturn(read);
  return recordReturn(pool, id, state, lines);
}

export const returnRoutes: Route[] = [
  {
    method: 'POST',
    path: '/api/orders/:id/returns',
    handle: async (context) => ({ status: 201, json: await record(context) }),
  },
];
