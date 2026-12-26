# Pay several invoices with one payment

## Why

Some customers pay all their open invoices at once, often not the full sum. Before this change a payment took the whole total of exactly one invoice, so neither a shared payment nor a part payment could be recorded.

## What changed

- A new call for admin and staff, POST /api/payments, charges the card once and splits the amount over invoices of one customer in proportion to what is open on each. Leftover cents go by largest remainder, ties to the lower id.
- It refuses, in a fixed order and without charging: bad input, an unknown invoice, invoices of several customers, an amount above the open sum, and a paid invoice named among open ones.
- A declined or failed charge is recorded on each invoice with a share, and writes one "payment failed" log line for each.
- Migration 022 drops the index that allowed one succeeded payment per invoice and adds a plain index on the invoice id. It is 022 and not the 021 of the spec, because 021 was already taken on the main branch.
- The single-invoice payment charges only what is open.
- The invoice page shows the paid and the open amount, and the pay button shows the open amount.
- The API notes and the readme are updated.

## How verified

The test script (type check, vitest and pytest) and the build passed on the code after the main branch was merged in. The code and its security points were reviewed by reading the diff, including the merge with the order reservation, single-order call and invoice address changes; no defect or clash was found.

Not verified: no manual run of the application in this verification (the automated reviewer's live run was before the merge), no real payment provider (only the stand-in), and no rehearsal of the deploy or a rollback.

- AC1: test/payments.test.ts "charges once and splits the amount in proportion, in ascending invoice id" - passed
- AC2: test/payments-split.test.ts "gives a tied cent to the earlier entry" and "gives the cents left over to the largest remainders", test/payments.test.ts "splits by what is still open after an earlier part payment" - passed
- AC3: test/payments.test.ts "charges once and splits the amount in proportion, in ascending invoice id" and "lists a share of 0 and does not store it" - passed
- AC4: test/payments.test.ts "charges once and splits the amount in proportion, in ascending invoice id" - passed
- AC5: test/payments.test.ts "refuses in a fixed order, and charges and saves nothing" - passed
- AC6: test/payments.test.ts "refuses in a fixed order, and charges and saves nothing" - passed
- AC7: test/payments.test.ts "refuses input that is not valid, and charges and saves nothing" and "refuses in a fixed order, and charges and saves nothing" - passed
- AC8: test/payments.test.ts "records a declined charge for each share, changes no invoice and writes a line for each" and "records a error charge for each share, changes no invoice and writes a line for each" - passed
- AC9: test/payments.test.ts "takes one of two payments of the full sum with the ids in opposite order", "never takes more than is open" and "takes turns with a payment of one invoice", test/invoices.test.ts "takes the money once when two payments arrive together" - passed
- AC10: test/payments-open.test.ts "charges what is open, keeps the shape of the answer and then refuses" - passed
- AC11: test/payments.test.ts "shows what was paid and what is open, to staff and to the customer" - passed
- AC12: test/payments.test.ts "is refused for a customer and without a session" - passed

## Risk and rollback

This changes how money is charged and changes the database.

- Sending the same part payment twice charges twice while enough is open. Recognising a repeated request is a separate ticket.
- The charge happens inside the database transaction, as before. The named invoices stay locked while the provider answers, and a failed commit after a successful charge leaves it unrecorded.
- Fixing forward is preferred. A plain revert does not start, because the applied migration file 022 must stay.
- The old code charges the whole total of an open invoice. Before a code-only rollback, settle or block open invoices that have succeeded payments. An old instance still running during the deploy has the same overcharge risk.
- The dropped unique index cannot be restored once an invoice has two succeeded payments.

## Out of scope

Paying money back, a web screen for paying several invoices, payments by customer accounts, overpayment and credit, choosing the split by hand, recognising repeated requests, and the printable invoice.
