// The credit note of a return. The invoice service makes the page; this app computes the totals
// itself and shows the page only when the service's totals are the same.
import type pg from 'pg';
import { findCustomer } from '../customers/store.js';
import { askInvoiceService, type InvoiceRequest } from '../invoices/service.js';
import { checkSameTotals, customerLines } from '../invoices/store.js';
import { getOrder } from '../orders/store.js';
import { lineNetCents, lineTaxCents, type Totals } from '../pricing/totals.js';
import { returnRefundCents, type RefundLine } from './refund.js';
import { getReturn, piecesReturnedBefore, type ReturnDetailLine } from './store.js';

/** The page of a return as a credit note: the pieces of each line, their tax and the refund as the total. */
export async function creditNote(pool: pg.Pool, invoiceServiceUrl: string, returnId: number): Promise<string> {
  const ret = await getReturn(pool, returnId);
  const order = await getOrder(pool, ret.orderId);
  const customer = (await findCustomer(pool, order.customerId))!;
  const earlier = await piecesReturnedBefore(pool, ret.orderId, returnId);

  // One request line per order line; a line named twice has its pieces added together.
  const groups = new Map<number, { line: ReturnDetailLine; quantity: number }>();
  for (const line of ret.lines) {
    const group = groups.get(line.orderLineId);
    if (group) group.quantity += line.quantity;
    else groups.set(line.orderLineId, { line, quantity: line.quantity });
  }

  const lines: InvoiceRequest['lines'] = [];
  const refundLines: RefundLine[] = [];
  let net = 0;
  let tax = 0;
  for (const { line, quantity } of groups.values()) {
    const before = earlier.get(line.orderLineId) ?? 0;
    const priced = { unitPriceCents: line.unitPriceCents, taxRate: line.taxRate };
    net += lineNetCents({ quantity, ...priced });
    // The tax of this return is the tax of all the pieces less the tax of the earlier ones.
    tax += lineTaxCents({ quantity: before + quantity, ...priced }) - lineTaxCents({ quantity: before, ...priced });
    refundLines.push({ orderLineId: line.orderLineId, ...priced, before, requested: quantity });
    lines.push({
      description: `${line.code} ${line.name}`,
      quantity,
      unit_price_cents: line.unitPriceCents,
      tax_rate: line.taxRate,
      agreed_price: line.agreedPrice,
      normal_price_cents: line.normalPriceCents,
      before,
    });
  }

  const own: Totals = { netCents: net, taxCents: tax, totalCents: net + tax };
  // Same figures as the refund of the return, which is what the customer is paid back.
  if (own.totalCents !== returnRefundCents(refundLines)) {
    throw new Error(`The credit note of return ${returnId} does not add up to its refund`);
  }

  const answer = await askInvoiceService(invoiceServiceUrl, {
    title: 'Credit note',
    show_shipping: false,
    shipping_cents: 0,
    customer: customerLines(customer),
    lines,
  });
  checkSameTotals(own, answer);
  return answer.html;
}
