import { assertOrderOf, isCustomer } from '../accounts/access.js';
import { citiesOf, listCustomers } from '../customers/store.js';
import { listEmailsOfOrder } from '../emails/store.js';
import { invoiceShippingCents } from '../invoices/store.js';
import { formWhole, type Fields } from '../http/input.js';
import type { Context, Route } from '../http/router.js';
import { orderTotals, shippingCents } from '../pricing/totals.js';
import { listProducts } from '../products/store.js';
import { listReturnRows } from '../returns/store.js';
import { ordersCsv } from './csv.js';
import { filterByStatus, parseStatusFilter } from './filter.js';
import { readLine, readNewOrder, readShipment } from './input.js';
import { lastPage, pageOf, parsePage } from './paging.js';
import { newOrderPage, orderPage, ordersPage } from './pages.js';
import { parseSort, sortOrders } from './sort.js';
import { countByStatus } from './status.js';
import {
  addLine,
  cancelOrder,
  createOrder,
  getOrder,
  listInvoiceTotalsOf,
  listLinesOf,
  listOrderExport,
  listOrders,
  placeOrder,
  shipOrder,
  type Order,
} from './store.js';

function create({ pool, fields }: Context, read: Fields = fields): Promise<Order> {
  const { customerId, note, discountCode } = readNewOrder(read);
  return createOrder(pool, customerId, note, discountCode);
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

/**
 * A customer sees only its own orders; admin and staff see all of them (undefined). A customer with no customer
 * id matches no order: ids start at 1, so 0 matches none.
 */
const customerOf = (account: Context['account']): number | undefined =>
  isCustomer(account) ? (account?.customerId ?? 0) : undefined;

export const orderRoutes: Route[] = [
  {
    method: 'GET',
    path: '/api/orders',
    customerAllowed: true,
    handle: async ({ pool, account }) => ({ json: { orders: await listOrders(pool, customerOf(account)) } }),
  },
  {
    method: 'GET',
    path: '/api/orders.csv',
    customerAllowed: true,
    handle: async ({ pool, account }) => ({
      text: ordersCsv(await listOrderExport(pool, customerOf(account))),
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
  ...action('cancel', ({ pool, id, account }) => cancelOrder(pool, id, account?.role)),
  ...action('ship', ship),
  {
    method: 'GET',
    path: '/orders',
    customerAllowed: true,
    handle: async ({ pool, query, account }) => {
      const sort = parseSort(query);
      const page = parsePage(query);
      const status = parseStatusFilter(query);
      // The customer scope applies first, so a customer only ever sees its own orders. The counts cover all of them,
      // before the status filter, the rows and the sort.
      const scoped = await listOrders(pool, customerOf(account));
      const counts = countByStatus(scoped);
      const orders = filterByStatus(scoped, status);
      const lines = await listLinesOf(pool, orders.map((order) => order.id));
      const invoices = await listInvoiceTotalsOf(pool, orders.map((order) => order.id));
      const cities = await citiesOf(pool, [...new Set(orders.map((order) => order.customerId))]);
      // An invoiced order shows its invoice's totals; any other order shows the totals of its lines.
      const rows = orders.map((order) => {
        const orderLines = lines.get(order.id) ?? [];
        return {
          ...order,
          totals: invoices.get(order.id) ?? orderTotals(orderLines),
          lineCount: orderLines.length,
          customerCity: cities.get(order.customerId) ?? '',
        };
      });
      const sorted = sortOrders(rows, sort);
      const pages = lastPage(sorted.length);
      // An invalid page shows no rows; a page past the last one slices to nothing.
      const shown = page === null ? [] : pageOf(sorted, page);
      return { page: ordersPage(shown, isCustomer(account), { page, lastPage: pages, query }, status, counts) };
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
    customerAllowed: true,
    handle: async ({ pool, id, account }) => {
      await assertOrderOf(pool, account, id);
      const order = await getOrder(pool, id);
      const returns = await listReturnRows(pool, id);
      // An invoiced order shows its invoice's totals and shipping, so an invoice made before the heavy rate keeps them.
      const invoice = (await listInvoiceTotalsOf(pool, [id])).get(id);
      const totals = invoice ?? orderTotals(order.lines);
      const shipping = invoice ? invoiceShippingCents(invoice, order.lines) : shippingCents(order.lines);
      // A customer's view has no product list and no e-mail section.
      const staff = isCustomer(account)
        ? undefined
        : { products: await listProducts(pool), emails: await listEmailsOfOrder(pool, id) };
<<<<<<< a9484bb89692dc2a8f1d797729f7d4e85b668f93
      return { page: orderPage(order, totals, shipping, returns, staff) };
=======
      return { page: orderPage(order, orderTotals(order.lines), returns, staff, account?.role === 'admin') };
>>>>>>> c8863a67000ba538f66de3b6a1c32c7bc43f7a0c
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
