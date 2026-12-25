import { assertOrderOf, assertReturnOf } from '../accounts/access.js';
import { getOrder } from '../orders/store.js';
import { formWhole, type Fields } from '../http/input.js';
import type { Context, Route } from '../http/router.js';
import { Html } from '../web/html.js';
import { readReturn } from './input.js';
import { creditNote } from './print.js';
import { listReturns, recordReturn, refundReturn } from './store.js';

function record({ pool, id, fields }: Context, read: Fields = fields) {
  const { condition, lines } = readReturn(read);
  return recordReturn(pool, id, condition, lines);
}

/**
 * The order page's form: the field `state` is the condition, and each line's field `line_<lineId>` is its
 * pieces. An empty field or a typed 0 leaves the line out. The rules and the store check what is left.
 */
async function recordFromForm({ pool, id, fields }: Context): Promise<void> {
  const order = await getOrder(pool, id);
  const lines = order.lines.flatMap((line) => {
    const value = fields[`line_${line.id}`];
    const typed = typeof value === 'string' ? value.trim() : value;
    if (typed === undefined || typed === '') return [];
    const quantity = formWhole(typed);
    if (quantity === 0) return [];
    return [{ lineId: line.id, quantity }];
  });
  const { condition, lines: checked } = readReturn({ condition: fields.state, lines });
  await recordReturn(pool, id, condition, checked);
}

export const returnRoutes: Route[] = [
  {
    method: 'POST',
    path: '/api/orders/:id/returns',
    handle: async (context) => ({ status: 201, json: await record(context) }),
  },
  {
    method: 'POST',
    path: '/orders/:id/returns',
    handle: async (context) => {
      await recordFromForm(context);
      return { redirect: `/orders/${context.id}` };
    },
  },
  {
    method: 'POST',
    path: '/returns/:id/refund',
    handle: async ({ pool, id }) => {
      const ret = await refundReturn(pool, id);
      return { redirect: `/orders/${ret.orderId}` };
    },
  },
  {
    method: 'GET',
    path: '/api/orders/:id/returns',
    customerAllowed: true,
    handle: async ({ pool, id, account }) => {
      await assertOrderOf(pool, account, id);
      return { status: 200, json: { returns: await listReturns(pool, id) } };
    },
  },
  {
    method: 'POST',
    path: '/api/returns/:id/refund',
    handle: async ({ pool, id }) => ({ status: 200, json: await refundReturn(pool, id) }),
  },
  {
    method: 'GET',
    path: '/returns/:id/print',
    customerAllowed: true,
    // The invoice service escapes everything it puts into its page. The owner is checked before the service is asked.
    handle: async ({ pool, id, invoiceServiceUrl, account }) => {
      await assertReturnOf(pool, account, id);
      return { page: new Html(await creditNote(pool, invoiceServiceUrl, id)) };
    },
  },
];
