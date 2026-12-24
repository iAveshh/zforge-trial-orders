import type { Order, Shipment } from './store.js';

export interface EmailText {
  subject: string;
  body: string;
}

/** The e-mail saved when an order is placed. Plain text only. */
export function placedEmail(order: Order): EmailText {
  const lines = [`Thank you. We have your order ${order.id}.`];
  if (order.deliveryDate) lines.push(`Expected delivery: ${order.deliveryDate}.`);
  return { subject: `Order ${order.id} has been placed`, body: lines.join('\n') };
}

/** The e-mail saved when an order ships, with the carrier and the tracking code as stored. Plain text only. */
export function shippedEmail(order: Order, shipment: Shipment): EmailText {
  const lines = [
    `Order ${order.id} has shipped.`,
    `Carrier: ${shipment.carrier}`,
    `Tracking code: ${shipment.trackingCode}`,
  ];
  return { subject: `Order ${order.id} has shipped`, body: lines.join('\n') };
}
