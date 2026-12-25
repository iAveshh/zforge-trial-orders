import { assertInvoiceOf, isCustomer } from '../accounts/access.js';
import { findCustomer } from '../customers/store.js';
import { readText } from '../http/input.js';
import type { Context, Route } from '../http/router.js';
import { getOrder } from '../orders/store.js';
import { Html } from '../web/html.js';
import { invoicePage } from './pages.js';
import {
  createInvoice,
  getInvoice,
  invoiceShippingCents,
  listPayments,
  payInvoice,
  printableInvoice,
} from './store.js';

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
    customerAllowed: true,
    handle: async ({ pool, id, account }) => {
      await assertInvoiceOf(pool, account, id);
      const invoice = await getInvoice(pool, id);
      const order = await getOrder(pool, invoice.orderId);
      const customer = (await findCustomer(pool, order.customerId))!;
      const payments = await listPayments(pool, id);
      const shipping = invoiceShippingCents(invoice, order.lines);
      return { page: invoicePage(invoice, order, customer, shipping, payments, isCustomer(account)) };
    },
  },
  {
    method: 'GET',
    path: '/invoices/:id/print',
    customerAllowed: true,
    // The service escapes everything it puts into its page. The owner is checked before the service is asked.
    handle: async ({ pool, id, invoiceServiceUrl, account }) => {
      await assertInvoiceOf(pool, account, id);
      return { page: new Html(await printableInvoice(pool, invoiceServiceUrl, id)) };
    },
  },
];
