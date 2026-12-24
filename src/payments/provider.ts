// A stand-in for a payment provider. It moves no money.
import { randomUUID } from 'node:crypto';

export type PaymentStatus = 'succeeded' | 'declined' | 'error';

export interface Charge {
  status: PaymentStatus;
  reference: string;
}

/** tok_ok succeeds, tok_error fails, and every other token, tok_declined among them, is declined. */
export async function charge(cardToken: string, _amountCents: number): Promise<Charge> {
  const status = cardToken === 'tok_ok' ? 'succeeded' : cardToken === 'tok_error' ? 'error' : 'declined';
  return { status, reference: `pay_${randomUUID()}` };
}

/** Pays an amount back. The stand-in always succeeds, whatever the amount, and makes no network call. */
export async function refund(_amountCents: number): Promise<Charge> {
  return { status: 'succeeded', reference: `ref_${randomUUID()}` };
}
