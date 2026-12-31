import { assertOrderOf, isCustomer } from '../accounts/access.js';
import { citiesOf, findCustomer, listCustomers } from '../customers/store.js';
import { listEmailsOfOrder } from '../emails/store.js';
import { notFound } from '../http/errors.js';
import { formWhole, type Fields } from '../http/input.js';
import type { Context, Route } from '../http/router.js';
import { totalsOf } from '../pricing/totals.js';
import { getWarehouse } from '../warehouses/store.js';
import { listProducts } from '../products/store.js';
import { listReturnRows } from '../returns/store.js';
import { shippingZone } from '../shared/shipping-zone.js';
import { ordersCsv } from './csv.js';
import { filterByStatus, parseStatusFilter } from './filter.js';
import { readLine, readLineId, readNewOrder, readNoteChange, readShipment } from './input.js';
import { lastPage, pageOf, parsePage } from './paging.js';
import { newOrderPage, orderPage, ordersPage } from './pages.js';
import { parseCustomerSearch } from './search.js';
import { parseSort, sortOrders, type ListedOrderRow } from './sort.js';
import { countByStatus } from './status.js';
import {
  addLine,
  cancelOrder,
  changeNote,
  createOrder,
  getOrder,
  invoiceShippingByOrder,
  largestEarlierQuantity,
  listLinesOf,
  listOrderExport,
  listOrders,
  placeOrder,
  removeLine,
  shipOrder,
  type Order,
} from './store.js';
import { unusualQuantities } from './unusual.js';

/** The status of the invoice of each order that has one, by order id. An order with no invoice is not in the map. */
async function listInvoiceStates(pool: Context['pool'], orderIds: number[]): Promise<Map<number, 'open' | 'paid'>> {
  const states = new Map<number, 'open' | 'paid'>();
  if (orderIds.length === 0) return states;
  const result = await pool.query('SELECT order_id, status FROM invoices WHERE order_id = ANY($1::int[])', [orderIds]);
  for (const row of result.rows) states.set(row.order_id, row.status);
  return states;
}

function create({ pool, fields }: Context, read: Fields = fields): Promise<Order> {
  const { customerId, note, deliveryNote, discountCode, source } = readNewOrder(read);
  return createOrder(pool, customerId, note, deliveryNote, discountCode, source);
}

function add({ pool, id, fields }: Context, read: Fields = fields): Promise<Order> {
  const { productId, quantity } = readLine(read);
  return addLine(pool, id, productId, quantity);
}

function remove({ pool, id, fields }: Context, read: Fields = fields): Promise<Order> {
  return removeLine(pool, id, readLineId(read));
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
    method: 'GET',
    path: '/api/orders/:id',
    customerAllowed: true,
    handle: async ({ pool, id, account }) => {
      await assertOrderOf(pool, account, id);
      return { json: await getOrder(pool, id) };
    },
  },
  {
    method: 'GET',
    path: '/api/orders/:id/warehouse',
    handle: async ({ pool, id }) => {
      const { warehouseId } = await getOrder(pool, id);
      if (warehouseId === null) throw notFound('Warehouse');
      const { id: warehouse, name, city, phone } = await getWarehouse(pool, warehouseId);
      return { json: { id: warehouse, name, city, phone } };
    },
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
  {
    method: 'POST',
    path: '/api/orders/:id/remove-line',
    handle: async (context) => ({ json: await remove(context) }),
  },
  ...action('place', ({ pool, id }) => placeOrder(pool, id)),
  ...action('cancel', ({ pool, id, account }) => cancelOrder(pool, id, account?.role)),
  ...action('ship', ship),
  ...action('note', async ({ pool, id, fields }) => changeNote(pool, id, readNoteChange(fields))),
  {
    method: 'GET',
    path: '/orders',
    customerAllowed: true,
    handle: async ({ pool, query, account }) => {
      const sort = parseSort(query);
      const page = parsePage(query);
      const status = parseStatusFilter(query);
      const search = parseCustomerSearch(query);
      // The customer scope applies first, so a customer only ever sees its own orders. The counts cover all of them,
      // before the search, the status filter, the rows and the sort.
      const scoped = await listOrders(pool, customerOf(account));
      const counts = countByStatus(scoped);
      // The search narrows the orders the customer restriction already allows; it never widens them.
      const found = search === '' ? scoped : await listOrders(pool, customerOf(account), search);
      const orders = filterByStatus(found, status);
      const ids = orders.map((order) => order.id);
      const lines = await listLinesOf(pool, ids);
      const shipping = await invoiceShippingByOrder(pool, ids);
      const states = await listInvoiceStates(pool, ids);
      const cities = await citiesOf(pool, [...new Set(orders.map((order) => order.customerId))]);
      // An invoiced order shows its invoice's totals; any other order shows the totals of its lines.
      const rows: ListedOrderRow[] = orders.map((order) => {
        const orderLines = lines.get(order.id) ?? [];
        return {
          ...order,
          totals: totalsOf(orderLines, shipping.get(order.id) ?? null),
          lineCount: orderLines.length,
          customerCity: cities.get(order.customerId) ?? '',
          invoiceState: states.get(order.id) ?? 'none',
        };
      });
      const sorted = sortOrders(rows, sort);
      const pages = lastPage(sorted.length);
      // An invalid page shows no rows; a page past the last one slices to nothing.
      const shown = page === null ? [] : pageOf(sorted, page);
      const today = new Date().toISOString().slice(0, 10);
      return {
        page: ordersPage(shown, isCustomer(account), { page, lastPage: pages, query }, status, counts, search, today),
      };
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
      const customer = await findCustomer(pool, order.customerId);
      // The order query joins the customer, so this does not happen; the page never shows a made-up zone.
      if (!customer) throw notFound('Customer');
      const returns = await listReturnRows(pool, id);
      // A customer's view has no product list and no e-mail section.
      const staff = isCustomer(account)
        ? undefined
        : { products: await listProducts(pool, '', 'code'), emails: await listEmailsOfOrder(pool, id) };
      // An invoiced order shows the shipping of its invoice, so an invoice made under an older rule keeps it.
      const shipping = await invoiceShippingByOrder(pool, [id]);
      const mayCancelPlaced = account?.role === 'admin';
      const totals = totalsOf(order.lines, shipping.get(id) ?? null);
      const zone = shippingZone(customer.country, customer.postcode);
      const unusual =
        order.status === 'draft'
          ? unusualQuantities(order.lines, await largestEarlierQuantity(pool, order.customerId, order.id))
          : [];
      return { page: orderPage(order, totals, returns, staff, mayCancelPlaced, zone, unusual) };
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
  {
    method: 'POST',
    path: '/orders/:id/remove-line',
    handle: async (context) => {
      await remove(context, { lineId: formWhole(context.fields.lineId) });
      return { redirect: `/orders/${context.id}` };
    },
  },
];
