import { listCustomers } from '../customers/store.js';
import { listEmailsOfOrder } from '../emails/store.js';
import { formWhole, type Fields } from '../http/input.js';
import type { Context, Route } from '../http/router.js';
import { orderTotals } from '../pricing/price.js';
import { listProducts } from '../products/store.js';
import { listReturnRows } from '../returns/store.js';
import { ordersCsv } from './csv.js';
import { readLine, readNewOrder, readShipment } from './input.js';
import { newOrderPage, orderPage, ordersPage } from './pages.js';
import { parseSort, sortOrders } from './sort.js';
import {
  addLine,
  cancelOrder,
  createOrder,
  getOrder,
  listLinesOf,
  listOrderExport,
  listOrders,
  placeOrder,
  shipOrder,
  type Order,
} from './store.js';

function create({ pool, fields }: Context, read: Fields = fields): Promise<Order> {
  const { customerId, note } = readNewOrder(read);
  return createOrder(pool, customerId, note);
}

function add({ pool, id, fields }: Context, read: Fields = fields): Promise<Order> {
  const { productId, quantity } = readLine(read);
  return addLine(pool, id, productId, quantity);
}

function ship({ pool, id, fields }: Context): Promise<Order> {
  const { carrier, trackingCode } = readShipment(fields);
  return shipOrder(pool, id, carrier, trackingCode);
}

/** The API call and the form for one button on the order page. */
function action(name: string, run: (context: Context) => Promise<Order>): Route[] {
  return [
    { method: 'POST', path: `/api/orders/:id/${name}`, handle: async (context) => ({ json: await run(context) }) },
    {
      method: 'POST',
      path: `/orders/:id/${name}`,
      handle: async (context) => {
        await run(context);
        return { redirect: `/orders/${context.id}` };
      },
    },
  ];
}

export const orderRoutes: Route[] = [
  { method: 'GET', path: '/api/orders', handle: async ({ pool }) => ({ json: { orders: await listOrders(pool) } }) },
  {
    method: 'GET',
    path: '/api/orders.csv',
    handle: async ({ pool }) => ({
      text: ordersCsv(await listOrderExport(pool)),
      contentType: 'text/csv; charset=utf-8',
      filename: 'orders.csv',
    }),
  },
  {
    method: 'POST',
    path: '/api/orders',
    handle: async (context) => ({ status: 201, json: await create(context) }),
  },
  {
    method: 'POST',
    path: '/api/orders/:id/lines',
    handle: async (context) => ({ status: 201, json: await add(context) }),
  },
  ...action('place', ({ pool, id }) => placeOrder(pool, id)),
  ...action('cancel', ({ pool, id }) => cancelOrder(pool, id)),
  ...action('ship', ship),
  {
    method: 'GET',
    path: '/orders',
    handle: async ({ pool, query }) => {
      const sort = parseSort(query);
      const orders = await listOrders(pool);
      const lines = await listLinesOf(pool, orders.map((order) => order.id));
      const rows = orders.map((order) => ({ ...order, totals: orderTotals(lines.get(order.id) ?? []) }));
      return { page: ordersPage(sortOrders(rows, sort)) };
    },
  },
  {
    method: 'GET',
    path: '/orders/new',
    handle: async ({ pool }) => ({ page: newOrderPage(await listCustomers(pool)) }),
  },
  {
    method: 'GET',
    path: '/orders/:id',
    handle: async ({ pool, id }) => {
      const order = await getOrder(pool, id);
      const emails = await listEmailsOfOrder(pool, id);
      const returns = await listReturnRows(pool, id);
      return { page: orderPage(order, await listProducts(pool), orderTotals(order.lines), emails, returns) };
    },
  },
  {
    method: 'POST',
    path: '/orders',
    handle: async (context) => {
      const order = await create(context, { ...context.fields, customerId: formWhole(context.fields.customerId) });
      return { redirect: `/orders/${order.id}` };
    },
  },
  {
    method: 'POST',
    path: '/orders/:id/lines',
    handle: async (context) => {
      const { productId, quantity } = context.fields;
      await add(context, { productId: formWhole(productId), quantity: formWhole(quantity) });
      return { redirect: `/orders/${context.id}` };
    },
  },
];
