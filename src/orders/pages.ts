import type { Customer } from '../customers/store.js';
import type { EmailRow } from '../emails/store.js';
import type { Product } from '../products/store.js';
import type { Totals } from '../pricing/price.js';
import { formatCents } from '../shared/text.js';
import { html, type Html } from '../web/html.js';
import { layout } from '../web/layout.js';
import type { Order } from './store.js';
import type { ListedOrder } from './sort.js';

const day = (date: Date) => date.toISOString().slice(0, 10);

export function ordersPage(orders: ListedOrder[]): Html {
  return layout(
    'Orders',
    html`<p><a href="/orders/new">New order</a> <a href="/api/orders.csv">Download CSV</a></p>
      <div class="table">
        <table>
          <thead>
            <tr>
              <th>Order</th>
              <th><a href="/orders?sort=customer">Customer</a></th>
              <th>Status</th>
              <th><a href="/orders?sort=date">Created</a></th>
              <th>Delivery</th>
              <th class="number"><a href="/orders?sort=total">Total</a></th>
            </tr>
          </thead>
          <tbody>
            ${orders.map(
              (order) => html`<tr>
                <td><a href="/orders/${order.id}">#${order.id}</a></td>
                <td class="name">${order.customerName}</td>
                <td>${order.status}</td>
                <td>${day(order.createdAt)}</td>
                <td>${order.deliveryDate}</td>
                <td class="number">${formatCents(order.totals.totalCents)}</td>
              </tr>`,
            )}
          </tbody>
        </table>
      </div>`,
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

function actions(order: Order): Html {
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
    (order.status === 'draft' || order.status === 'placed') &&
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

export function orderPage(order: Order, products: Product[], totals: Totals, emails: EmailRow[]): Html {
  return layout(
    `Order #${order.id}`,
    html`<dl>
        <dt>Customer</dt>
        <dd>${order.customerName}</dd>
        <dt>Status</dt>
        <dd>${order.status}</dd>
        <dt>Warehouse</dt>
        <dd>${order.warehouseName ??
          (order.status === 'cancelled'
            ? 'None: the order was cancelled before it was placed'
            : 'No warehouse chosen until the order is placed')}</dd>
        <dt>Created</dt>
        <dd>${day(order.createdAt)}</dd>
        ${order.deliveryDate &&
        html`<dt>Delivery</dt>
          <dd>${order.deliveryDate}</dd>`}
        ${order.note &&
        html`<dt>Note</dt>
          <dd>${order.note}</dd>`}
        ${order.shipment &&
        html`<dt>Carrier</dt>
          <dd>${order.shipment.carrier}</dd>
          <dt>Tracking code</dt>
          <dd>${order.shipment.trackingCode}</dd>`}
      </dl>
      <div class="table">
        <table>
          <thead>
            <tr>
              <th>Code</th>
              <th>Product</th>
              <th class="number">Quantity</th>
              <th class="number">Unit price</th>
            </tr>
          </thead>
          <tbody>
            ${order.lines.map(
              (line) => html`<tr>
                <td>${line.code}</td>
                <td class="name">${line.name}</td>
                <td class="number">${line.quantity}</td>
                <td class="number">${formatCents(line.unitPriceCents)}</td>
              </tr>`,
            )}
          </tbody>
        </table>
      </div>
      <dl>
        <dt>Net, with shipping</dt>
        <dd>${formatCents(totals.netCents)}</dd>
        <dt>Tax</dt>
        <dd>${formatCents(totals.taxCents)}</dd>
        <dt>Total</dt>
        <dd>${formatCents(totals.totalCents)}</dd>
      </dl>
      ${order.invoiceId !== null &&
      html`<p><a href="/invoices/${order.invoiceId}">Invoice ${order.invoiceNumber}</a></p>`}
      ${emailsSection(emails)}
      ${actions(order)} ${order.status === 'draft' && addLineForm(order, products)}`,
  );
}
