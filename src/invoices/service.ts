import { AppError } from '../http/errors.js';
import type { Totals } from '../pricing/totals.js';

const TIMEOUT_MS = 5_000;

/** What the invoice service is sent; the names are those of its JSON. */
export interface InvoiceRequest {
  /** The heading of the page; the service prints "Invoice <number>" when it is empty or left out. */
  title?: string;
  number?: string;
  issued_on?: string;
  /** False leaves the Shipping row off the page (a credit note). Left out, the row is shown. */
  show_shipping?: boolean;
  customer: string[];
  lines: {
    description: string;
    quantity: number;
    unit_price_cents: number;
    tax_rate: number;
    agreed_price: boolean;
    normal_price_cents: number | null;
    /** Pieces of this line returned earlier, for the tax of a credit note; zero or left out for none. */
    before?: number;
  }[];
  shipping_cents: number;
}

export interface InvoiceAnswer extends Totals {
  html: string;
}

const unavailable = () => new AppError(502, 'invoice_service_unavailable', 'The invoice service did not answer');

export async function askInvoiceService(url: string, request: InvoiceRequest): Promise<InvoiceAnswer> {
  let answer: unknown;
  try {
    const response = await fetch(`${url}/invoices`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(request),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!response.ok) throw new Error(`status ${response.status}`);
    answer = await response.json();
  } catch (error) {
    console.error('invoice service:', error);
    throw unavailable();
  }
  const { net_cents, tax_cents, total_cents, html } = (answer ?? {}) as Record<string, unknown>;
  if (
    typeof net_cents !== 'number' ||
    typeof tax_cents !== 'number' ||
    typeof total_cents !== 'number' ||
    typeof html !== 'string'
  ) {
    throw unavailable();
  }
  return { netCents: net_cents, taxCents: tax_cents, totalCents: total_cents, html };
}
