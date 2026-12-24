import { findCustomer } from '../customers/store.js';
import { readText } from '../http/input.js';
import type { Context, Route } from '../http/router.js';
import { getOrder } from '../orders/store.js';
import { Html } from '../web/html.js';
import { invoicePage } from './pages.js';
import { createInvoice, getInvoice, listPayments, payInvoice, printableInvoice } from './store.js';

const make = ({ pool, id, invoiceServiceUrl }: Context) => createInvoice(pool, invoiceServiceUrl, id);
const pay = ({ pool, id, fields }: Context) => payInvoice(pool, id, readText(fields, 'cardToken', 'Card token'));

export const invoiceRoutes: Route[] = [
  {
    method: 'POST',
    path: '/api/orders/:id/invoice',
    handle: async (context) => ({ status: 201, json: await make(context) }),
  },
  {
    method: 'POST',
    path: '/orders/:id/invoice',
    handle: async (context) => ({ redirect: `/invoices/${(await make(context)).id}` }),
  },
  { method: 'POST', path: '/api/invoices/:id/pay', handle: async (context) => ({ json: await pay(context) }) },
  {
    method: 'POST',
    path: '/invoices/:id/pay',
    handle: async (context) => {
      await pay(context);
      return { redirect: `/invoices/${context.id}` };
    },
  },
  {
    method: 'GET',
    path: '/invoices/:id',
    handle: async ({ pool, id }) => {
      const invoice = await getInvoice(pool, id);
      const order = await getOrder(pool, invoice.orderId);
      const customer = (await findCustomer(pool, order.customerId))!;
      return { page: invoicePage(invoice, order, customer, await listPayments(pool, id)) };
    },
  },
  {
    method: 'GET',
    path: '/invoices/:id/print',
    // The service escapes everything it puts into its page.
    handle: async ({ pool, id, invoiceServiceUrl }) => ({
      page: new Html(await printableInvoice(pool, invoiceServiceUrl, id)),
    }),
  },
];
