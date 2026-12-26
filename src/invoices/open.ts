import type pg from 'pg';

/** What is still open. A paid invoice has nothing open, whatever its payment rows say. */
export function openCents(invoice: { status: 'open' | 'paid'; totalCents: number }, paidCents: number): number {
  return invoice.status === 'paid' ? 0 : Math.max(0, invoice.totalCents - paidCents);
}

/** The succeeded payments of a list, added up. */
export function paidCentsOf(payments: { status: string; amountCents: number }[]): number {
  return payments.reduce((sum, payment) => (payment.status === 'succeeded' ? sum + payment.amountCents : sum), 0);
}

/** Paid cents by invoice id. Call it in its own statement, after the invoices are locked. */
export async function paidByInvoice(client: pg.PoolClient, ids: number[]): Promise<Map<number, number>> {
  const result = await client.query(
    `SELECT invoice_id AS id, sum(amount_cents)::bigint AS paid FROM payments
     WHERE invoice_id = ANY($1::int[]) AND status = 'succeeded' GROUP BY invoice_id`,
    [ids],
  );
  return new Map(result.rows.map((row) => [row.id, row.paid]));
}
