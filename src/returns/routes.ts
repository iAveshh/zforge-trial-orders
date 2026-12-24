import type { Fields } from '../http/input.js';
import type { Context, Route } from '../http/router.js';
import { Html } from '../web/html.js';
import { readReturn } from './input.js';
import { creditNote } from './print.js';
import { listReturns, recordReturn, refundReturn } from './store.js';

function record({ pool, id, fields }: Context, read: Fields = fields) {
  const { condition, lines } = readReturn(read);
  return recordReturn(pool, id, condition, lines);
}

export const returnRoutes: Route[] = [
  {
    method: 'POST',
    path: '/api/orders/:id/returns',
    handle: async (context) => ({ status: 201, json: await record(context) }),
  },
  {
    method: 'GET',
    path: '/api/orders/:id/returns',
    handle: async ({ pool, id }) => ({ status: 200, json: { returns: await listReturns(pool, id) } }),
  },
  {
    method: 'POST',
    path: '/api/returns/:id/refund',
    handle: async ({ pool, id }) => ({ status: 200, json: await refundReturn(pool, id) }),
  },
  {
    method: 'GET',
    path: '/returns/:id/print',
    // The invoice service escapes everything it puts into its page.
    handle: async ({ pool, id, invoiceServiceUrl }) => ({
      page: new Html(await creditNote(pool, invoiceServiceUrl, id)),
    }),
  },
];
