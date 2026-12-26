import type { Customer } from '../customers/store.js';
import type { Order } from '../orders/store.js';
import { lineNetCents } from '../pricing/totals.js';
import { formatCents } from '../shared/text.js';
import { html, type Html } from '../web/html.js';
import { layout } from '../web/layout.js';
<<<<<<< 8a18eb1810f91a30b63abfdface72c631fa4d818
import { openCents, paidCentsOf } from './open.js';
import type { Invoice, Payment } from './store.js';
=======
import { customerLines, type Invoice, type Payment } from './store.js';
>>>>>>> 49823a8ceb67002366a973d78988cd9178305d67

/** The invoice page. A customer's view has no pay form: a customer pays nothing through this application. */
export function invoicePage(
  invoice: Invoice,
  order: Order,
  customer: Customer,
  payments: Payment[],
  customerView = false,
): Html {
<<<<<<< 8a18eb1810f91a30b63abfdface72c631fa4d818
  const paid = paidCentsOf(payments);
  const open = openCents(invoice, paid);
=======
  // The carrier asks for the country in capitals. Only this page: the printed papers share customerLines.
  const address = customerLines({ ...customer, country: customer.country.toUpperCase() });
>>>>>>> 49823a8ceb67002366a973d78988cd9178305d67
  return layout(
    `Invoice ${invoice.number}`,
    html`<dl>
        <dt>Customer</dt>
        <dd>${address.map((line, index) => html`${index > 0 && html`<br>`}${line}`)}</dd>
        <dt>Order</dt>
        <dd><a href="/orders/${order.id}">#${order.id}</a></dd>
        <dt>Issued</dt>
        <dd>${invoice.issuedAt.toISOString().slice(0, 10)}</dd>
        <dt>Status</dt>
        <dd>${invoice.status}</dd>
      </dl>
      <div class="table">
        <table>
          <thead>
            <tr>
              <th>Product</th>
              <th class="number">Quantity</th>
              <th class="number">Unit price</th>
              <th class="number">Net</th>
            </tr>
          </thead>
          <tbody>
            ${order.lines.map(
              (line) => html`<tr>
                <td class="name">${line.code} ${line.name}${line.agreedPrice && line.normalPriceCents !== null && html`<br>Agreed price, normal price ${formatCents(line.normalPriceCents)}`}</td>
                <td class="number">${line.quantity}</td>
                <td class="number">${formatCents(line.unitPriceCents)}</td>
                <td class="number">${formatCents(lineNetCents(line))}</td>
              </tr>`,
            )}
          </tbody>
        </table>
      </div>
      <dl>
        <dt>Net, with shipping</dt>
        <dd>${formatCents(invoice.netCents)}</dd>
        <dt>Shipping</dt>
        <dd>${formatCents(invoice.shippingCents)}</dd>
        <dt>Tax</dt>
        <dd>${formatCents(invoice.taxCents)}</dd>
        <dt>Total</dt>
        <dd>${formatCents(invoice.totalCents)}</dd>
        <dt>Paid</dt>
        <dd>${formatCents(paid)}</dd>
        <dt>Open</dt>
        <dd>${formatCents(open)}</dd>
      </dl>
      <p><a href="/invoices/${invoice.id}/print">Printable invoice</a></p>
      ${!customerView && invoice.status === 'open' &&
      html`<form class="fields" method="post" action="/invoices/${invoice.id}/pay">
        <label>Card token <input name="cardToken" required maxlength="100" /></label>
        <button>Pay ${formatCents(open)}</button>
      </form>`}
      ${payments.length > 0 &&
      html`<h2>Payments</h2>
        <ul>
          ${payments.map(
            (payment) =>
              html`<li>${payment.createdAt.toISOString().slice(0, 10)}: ${formatCents(payment.amountCents)}, ${payment.status}</li>`,
          )}
        </ul>`}`,
  );
}
