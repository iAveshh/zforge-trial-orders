import type { Customer } from '../customers/store.js';
import type { EmailRow } from '../emails/store.js';
import type { Product } from '../products/store.js';
import type { OrderTotals } from '../pricing/totals.js';
import type { ReturnRecord } from '../returns/store.js';
import type { Zone } from '../shared/shipping-zone.js';
import { formatCents } from '../shared/text.js';
import { html, type Html } from '../web/html.js';
import { layout } from '../web/layout.js';
import type { Order, OrderSummary } from './store.js';
import type { ListedOrderRow, SortKey } from './sort.js';
import { STATUSES, type Status } from './status.js';
import type { UnusualQuantity } from './unusual.js';

const day = (date: Date) => date.toISOString().slice(0, 10);

/**
 * An order is overdue when it is placed, not shipped yet, and its delivery date has passed. On the delivery date
 * itself it is still in time. `today` is YYYY-MM-DD, and so is the delivery date (`src/db/pool.ts` maps DATE to
 * text), so comparing the texts compares the days.
 */
export function isOverdue(order: Pick<OrderSummary, 'status' | 'deliveryDate'>, today: string): boolean {
  return order.status === 'placed' && order.deliveryDate !== null && order.deliveryDate < today;
}

/**
 * The page of the order list: `page` is the page shown (null: a page value that is not valid), `lastPage` the number
 * of the last page, and `query` the parameters of the request, which the page links keep.
 */
export interface Paging {
  page: number | null;
  lastPage: number;
  query: URLSearchParams;
}

/** The address of a page of the order list: the other parameters kept, and no `page` for page 1. */
function pageHref(query: URLSearchParams, page: number): string {
  const params = new URLSearchParams(query);
  params.delete('page');
  if (page !== 1) params.set('page', String(page));
  const text = params.toString();
  return text === '' ? '/orders' : `/orders?${text}`;
}

/** The links between the pages: First page when the page is not valid or past the last one, then Previous and Next. */
function pagingLinks({ page, lastPage: last, query }: Paging): Html | undefined {
  const first =
    page === null || page > last ? html`<a href="${pageHref(query, 1)}">First page</a>` : undefined;
  const previous =
    page !== null && page - 1 >= 1 && page - 1 <= last
      ? html`<a href="${pageHref(query, page - 1)}">Previous</a>`
      : undefined;
  const next = page !== null && page + 1 <= last ? html`<a href="${pageHref(query, page + 1)}">Next</a>` : undefined;
  if (first === undefined && previous === undefined && next === undefined) return undefined;
  return html`<p>${first} ${previous} ${next}</p>`;
}

const capitalised = (value: string) => value.charAt(0).toUpperCase() + value.slice(1);

/**
 * The address of the list with the parameters that are set: the sort, the status and the customer search. The search
 * is URL-encoded, so `Miller & Sons` stays one value. The template escapes the `&` between the parameters.
 */
function listHref(sort: SortKey | undefined, status: Status | undefined, search: string): string {
  const params: string[] = [];
  if (sort !== undefined) params.push(`sort=${sort}`);
  if (status !== undefined) params.push(`status=${status}`);
  if (search !== '') params.push(`customer=${encodeURIComponent(search)}`);
  return params.length === 0 ? '/orders' : `/orders?${params.join('&')}`;
}

/**
 * The status links above the list. With no filter, All is plain text; with a filter, All is a link and the active
 * status is plain text. The links keep the customer search.
 */
function statusLinks(status: Status | undefined, search: string): Html {
  const all = status === undefined ? 'All' : html`<a href="${listHref(undefined, undefined, search)}">All</a>`;
  return html`<p class="statuses">${all}${STATUSES.map(
    (value) =>
      html` ${value === status ? capitalised(value) : html`<a href="${listHref(undefined, value, search)}">${capitalised(value)}</a>`}`,
  )}</p>`;
}

/**
 * The list of orders, with the customer search field, holding the search text, and the status links above it.
 * The rows are already filtered by the route. With `paging` the rows are shown only for a valid page up to the last
 * one, and the page links follow the table; without it every row of `orders` is shown. With `counts` (taken by the
 * route from all orders the viewer may see) the count of each status is shown above the table. A customer's list has
 * no "New order" link: a customer creates nothing.
 */
export function ordersPage(
  orders: ListedOrderRow[],
  customerView = false,
  paging?: Paging,
  status?: Status,
  counts?: Record<Status, number>,
  search = '',
  today = day(new Date()),
): Html {
  const shown = paging === undefined || (paging.page !== null && paging.page <= paging.lastPage) ? orders : [];
  return layout(
    'Orders',
    html`<p>${!customerView && html`<a href="/orders/new">New order</a> `}<a class="button" href="/api/orders.csv">Download CSV</a></p>
      <form method="get" action="/orders">
        ${status !== undefined && html`<input type="hidden" name="status" value="${status}">`}
        <label>Customer <input name="customer" maxlength="100" value="${search}"></label>
        <button>Search</button>
      </form>
      ${statusLinks(status, search)}
      ${counts &&
      html`<p>${STATUSES.map((value, index) => html`${index > 0 ? ', ' : ''}${counts[value]} ${value}`)}</p>`}
      <div class="table">
        <table>
          <thead>
            <tr>
              <th>Order</th>
              <th><a href="${listHref('customer', status, search)}">Customer</a></th>
              <th>City</th>
              <th>Status</th>
              <th>Invoice</th>
              <th><a href="${listHref('date', status, search)}">Created</a></th>
              <th>Delivery</th>
              <th class="number">Lines</th>
              <th class="number"><a href="${listHref('total', status, search)}">Total</a></th>
            </tr>
          </thead>
          <tbody>
            ${shown.map(
              (order) => html`<tr>
                <td><a href="/orders/${order.id}">#${order.id}</a></td>
                <td class="name">${order.customerName}</td>
                <td>${order.customerCity}</td>
                <td>${order.status}${isOverdue(order, today) && html` Overdue`}</td>
                <td>${order.invoiceState}</td>
                <td>${day(order.createdAt)}</td>
                <td>${order.deliveryDate}</td>
                <td class="number">${order.lineCount}</td>
                <td class="number">${formatCents(order.totals.totalCents)}</td>
              </tr>`,
            )}
          </tbody>
        </table>
      </div>
      ${paging && pagingLinks(paging)}`,
  );
}

export function newOrderPage(customers: Customer[]): Html {
  if (customers.length === 0) {
    return layout('New order', html`<p><a href="/customers">Add a customer</a> before the first order.</p>`);
  }
  return layout(
    'New order',
    html`<form class="fields" method="post" action="/orders">
      <label>
        Customer
        <select name="customerId">
          ${customers.map((customer) => html`<option value="${customer.id}">${customer.name}</option>`)}
        </select>
      </label>
      <label>Note <textarea name="note" maxlength="500" rows="3"></textarea></label>
      <label>Delivery note <input name="deliveryNote" maxlength="200" /></label>
      <label>Discount code <input name="discountCode" maxlength="20" /></label>
      <label>
        Source
        <select name="source">
          <option value="phone" selected>phone</option>
          <option value="email">email</option>
          <option value="web">web</option>
        </select>
      </label>
      <button>Create order</button>
    </form>`,
  );
}

function addLineForm(order: Order, products: Product[]): Html {
  if (products.length === 0) return html`<p><a href="/products">Add a product</a> before the first line.</p>`;
  return html`<h2>Add a line</h2>
    <form class="fields" method="post" action="/orders/${order.id}/lines">
      <label>
        Product
        <select name="productId">
          ${products.map((product) => html`<option value="${product.id}">${product.code} ${product.name}</option>`)}
        </select>
      </label>
      <label>Quantity <input name="quantity" type="number" value="1" required /></label>
      <button>Add line</button>
    </form>`;
}

/** The form to change the note of a draft. No whitespace around the value: it would show in the field. */
function noteForm(order: Order): Html {
  return html`<form class="fields" method="post" action="/orders/${order.id}/note">
    <label>Note <textarea name="note" maxlength="500" rows="3">${order.note}</textarea></label>
    <button>Save note</button>
  </form>`;
}

/** The action buttons. A placed order's cancel button is shown to an admin only: staff cancel drafts. */
function actions(order: Order, mayCancelPlaced: boolean): Html {
  const button = (action: string, label: string) =>
    html`<form method="post" action="/orders/${order.id}/${action}"><button>${label}</button></form>`;
  return html`<div class="actions">
    ${order.status === 'draft' && button('place', 'Place order')}
    ${order.status === 'placed' &&
    html`<form class="fields" method="post" action="/orders/${order.id}/ship">
      <label>Carrier <input name="carrier" required maxlength="100" /></label>
      <label>Tracking code <input name="trackingCode" required maxlength="100" /></label>
      <button>Ship order</button>
    </form>`}
    ${order.invoiceId === null &&
    (order.status === 'placed' || order.status === 'shipped') &&
    button('invoice', 'Create invoice')}
    ${order.invoiceId === null &&
    (order.status === 'draft' || (order.status === 'placed' && mayCancelPlaced)) &&
    button('cancel', 'Cancel order')}
  </div>`;
}

/** The e-mails of the order. Only a sent or failed e-mail can be resent. */
function emailsSection(emails: EmailRow[]): Html {
  if (emails.length === 0) return html`<h2>E-mails</h2>
    <p>No e-mails</p>`;
  return html`<h2>E-mails</h2>
    <div class="table">
      <table>
        <thead>
          <tr>
            <th>Subject</th>
            <th>Recipient</th>
            <th>Status</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          ${emails.map(
            (email) => html`<tr>
              <td class="name">${email.subject}</td>
              <td>${email.to}</td>
              <td>${email.status}</td>
              <td>
                ${(email.status === 'sent' || email.status === 'failed') &&
                html`<form method="post" action="/emails/${email.id}/resend"><button>Resend</button></form>`}
              </td>
            </tr>`,
          )}
        </tbody>
      </table>
    </div>`;
}

/**
 * The returns of a shipped order: the list, and the form to record one. Other orders have no section.
 * Each return's pieces are listed per order line, and each line's pieces already returned are shown.
 * A customer sees the list only: no "Pay back" button and no form to record a return.
 */
function returnsSection(order: Order, returns: ReturnRecord[], customerView: boolean): Html {
  const returnedBefore = new Map<number, number>();
  for (const ret of returns) {
    for (const line of ret.lines) {
      returnedBefore.set(line.lineId, (returnedBefore.get(line.lineId) ?? 0) + line.quantity);
    }
  }
  const piecesIn = (ret: ReturnRecord, lineId: number) =>
    ret.lines.filter((line) => line.lineId === lineId).reduce((sum, line) => sum + line.quantity, 0);

  return html`<h2>Returns</h2>
    ${returns.length === 0
      ? html`<p>No returns</p>`
      : html`<div class="table">
          <table>
            <thead>
              <tr>
                <th>Date</th>
                <th>Condition</th>
                ${order.lines.map(() => html`<th class="number">Pieces</th>`)}
                <th class="number">Refund</th>
                <th>Paid back</th>
              </tr>
            </thead>
            <tbody>
              ${returns.map(
                (ret) => html`<tr>
                  <td>${day(ret.createdAt)}</td>
                  <td>${ret.condition}</td>
                  ${order.lines.map(
                    (line) => html`<td class="number">${line.code}: ${piecesIn(ret, line.id)}</td>`,
                  )}
                  <td class="number">${formatCents(ret.refundCents)}</td>
                  <td>
                    ${ret.refundedAt ??
                    (!customerView &&
                      html`<form method="post" action="/returns/${ret.id}/refund"><button>Pay back</button></form>`)}
                  </td>
                </tr>`,
              )}
            </tbody>
          </table>
        </div>`}
    ${!customerView &&
    html`<h3>Record a return</h3>
    <form method="post" action="/orders/${order.id}/returns">
      <label>
        Condition
        <select name="state">
          <option value="unopened">Unopened</option>
          <option value="damaged">Damaged</option>
        </select>
      </label>
      <div class="table">
        <table>
          <thead>
            <tr>
              <th>Code</th>
              <th>Product</th>
              <th class="number">Shipped</th>
              <th class="number">Already returned</th>
              <th class="number">Pieces returned</th>
            </tr>
          </thead>
          <tbody>
            ${order.lines.map(
              (line) => html`<tr>
                <td>${line.code}</td>
                <td class="name">${line.name}</td>
                <td class="number">${line.quantity}</td>
                <td class="number">${returnedBefore.get(line.id) ?? 0}</td>
                <td><input name="line_${line.id}" type="number" min="0" /></td>
              </tr>`,
            )}
          </tbody>
        </table>
      </div>
      <button>Record return</button>
    </form>`}`;
}

/** What only staff see on an order: the products to add a line from, and the e-mails with their resend buttons. */
export interface StaffParts {
  products: Product[];
  emails: EmailRow[];
}

function removeLineForm(orderId: number, lineId: number): Html {
  return html`<form method="post" action="/orders/${orderId}/remove-line"><input type="hidden" name="lineId" value="${lineId}"><button>Remove</button></form>`;
}

/**
 * The order page. Without `staff` it is the customer view: no add-line form, no action form, no return or
 * refund control, and no e-mail section. The customer view is built, not hidden with CSS.
 */
export function orderPage(
  order: Order,
  totals: OrderTotals,
  returns: ReturnRecord[],
  staff: StaffParts | undefined,
  mayCancelPlaced: boolean,
  zone: Zone,
  unusual: UnusualQuantity[] = [],
): Html {
  const customerView = staff === undefined;
  const mayRemove = !customerView && order.status === 'draft';
  return layout(
    `Order #${order.id}`,
    html`<dl>
        <dt>Customer</dt>
        <dd>${order.customerName}</dd>
        <dt>Zone</dt>
        <dd>${zone}</dd>
        <dt>Status</dt>
        <dd>${order.status}</dd>
        <dt>Source</dt>
        <dd>${order.source}</dd>
        <dt>Warehouse</dt>
        <dd>${order.warehouseName ??
          (order.status === 'cancelled'
            ? 'None: the order was cancelled before it was placed'
            : 'No warehouse chosen until the order is placed')}</dd>
        <dt>Created</dt>
        <dd>${day(order.createdAt)}</dd>
        ${(order.status === 'placed' || order.status === 'shipped') &&
        order.placedAt &&
        html`<dt>Placed</dt>
          <dd>${day(order.placedAt)}</dd>`}
        ${order.deliveryDate &&
        html`<dt>Delivery</dt>
          <dd>${order.deliveryDate}</dd>`}
        ${order.note &&
        html`<dt>Note</dt>
          <dd>${order.note}</dd>`}
        ${order.deliveryNote &&
        html`<dt>Delivery note</dt>
          <dd>${order.deliveryNote}</dd>`}
        ${order.discountCode &&
        html`<dt>Discount code</dt>
          <dd>${order.discountCode}</dd>`}
        ${order.shipment &&
        html`<dt>Shipped</dt>
          <dd>${day(order.shipment.shippedAt)}</dd>
          <dt>Carrier</dt>
          <dd>${order.shipment.carrier}</dd>
          <dt>Tracking code</dt>
          <dd>${order.shipment.trackingCode}</dd>`}
      </dl>
      ${unusual.map(
        ({ code, quantity, largestBefore }) =>
          html`<p class="warning">Unusually large quantity of ${code}: ${quantity}. The largest quantity this customer ordered before is ${largestBefore}.</p>`,
      )}
      <div class="table">
        <table>
          <thead>
            <tr>
              <th>Code</th>
              <th>Product</th>
              <th class="number">Quantity</th>
              <th class="number">Unit price</th>
              ${mayRemove && html`<th></th>`}
            </tr>
          </thead>
          <tbody>
            ${order.lines.map(
              (line) => html`<tr>
                <td>${line.code}</td>
                <td class="name">${line.name}</td>
                <td class="number">${line.quantity}</td>
                <td class="number">${formatCents(line.unitPriceCents)}</td>
                ${mayRemove && html`<td>${removeLineForm(order.id, line.id)}</td>`}
              </tr>`,
            )}
          </tbody>
        </table>
      </div>
      <dl>
        <dt>Net, with shipping</dt>
        <dd>${formatCents(totals.netCents)}</dd>
        <dt>Shipping</dt>
        <dd>${formatCents(totals.shippingCents)}</dd>
        <dt>Tax</dt>
        <dd>${formatCents(totals.taxCents)}</dd>
        <dt>Total</dt>
        <dd>${formatCents(totals.totalCents)}</dd>
      </dl>
      ${order.invoiceId !== null &&
      html`<p><a href="/invoices/${order.invoiceId}">Invoice ${order.invoiceNumber}</a></p>`}
      ${staff && emailsSection(staff.emails)}
      ${order.status === 'shipped' && returnsSection(order, returns, customerView)}
      ${staff && order.status === 'draft' && noteForm(order)}
      ${staff && actions(order, mayCancelPlaced)} ${staff && order.status === 'draft' && addLineForm(order, staff.products)}`,
  );
}
