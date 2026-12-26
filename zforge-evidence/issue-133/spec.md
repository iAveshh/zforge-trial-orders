# Log each failed payment (issue-133, #133)

## Problem

When a payment fails, support finds nothing in the log and has to ask the customer. A declined or failed attempt is stored in the `payments` table and answered to the caller, but the application writes no message about it. The request log only has method, path, status and duration.

## Goals

Support sees in the application log which payment failed, for whom, for how much and what the provider answered.

## Non-goals

- A page for support.
- Logging successful payments.
- Logging refunds, including declined or failed ones.
- Changing the request log, the payment API, the database schema or what a caller sees.
- Logging refusals made before the provider is asked (unknown invoice, already paid, missing card token, not signed in, not allowed).
- Log storage, retention or alerting.

## Design

All payments go through `payInvoice` (`src/invoices/store.ts`), for both the API route and the web form, so the line is written there.

The line is plain text on standard output, written with `console.log` like the other application messages. It is not a pino JSON line, because it must start with `payment failed`.

    payment failed invoice=INV-2026-00001 order=12 customer=3 amountCents=12500 status=declined reference=pay_<uuid>

- `invoice`: the invoice number, which support and customers see.
- `order`, `customer`: their ids. No name, email or address.
- `amountCents`: the whole-cent amount sent to the provider.
- `status`: the provider's answer, `declined` or `error`.
- `reference`: the provider's reference.

If the call to the provider throws instead of answering, the line has `status=no_answer reference=none`, and the error continues as today. The thrown error's text is not put in the line, because it could hold the card token.

The line is written as soon as the outcome is known, before the attempt is inserted, so it is still written if recording the attempt then fails. The customer id is read before the provider is asked, with a plain `SELECT customer_id FROM orders` on the transaction's own client: no second pool connection and no lock on the order row.

`payInvoice` gets an optional `chargeFn` parameter that defaults to `charge`, as `refundReturn` has `refundFn`. No card token makes the stand-in throw, so AC3 is proven by an automated test with an injected provider, not in the running application.

The card token is never part of the line. The README notes the new line next to the request log.

## Alternatives

- A pino JSON record: consistent with the request log, but the line would start with `{`, not with `payment failed`.
- Logging in the route or in `failure()` in `src/app.ts`: it only sees an error code, not the provider's reference or the amount.
- Logging after the transaction commits: simpler to place, but a declined payment whose record could not be saved would leave no line.
- Logging the customer's name or email: easier to read, but puts personal data in the log when the id is enough to find the case.

## Acceptance criteria

1. A payment the provider declines writes exactly one log line that starts with `payment failed`, through both the API and the web form.
2. A payment the provider answers with an error writes exactly one such line.
3. A payment whose provider call throws writes exactly one such line, with the invoice number, order id, customer id, amount, `status=no_answer` and `reference=none`; the caller gets the same 500 as today and no attempt is recorded. Checked by an automated test with an injected provider.
4. For a declined or `error` answer the line holds the invoice number, order id, customer id, amount in cents, the provider's status and the provider's reference, and these match the invoice and the recorded attempt.
5. A successful payment writes no line that starts with `payment failed`.
6. The line never holds the card token or the customer's name, email or address.
7. The responses of the payment routes and the recorded attempts stay as they are now.

## Risks and rollback

- The line adds internal ids, an invoice number, an amount and a provider reference to the log. Whoever reads the log can see them.
- The reference comes from the provider. Today's stand-in makes it itself; a real provider's value should be checked to stay on one line.
- This touches the payment path. The medium tier fits because only logging and one read are added.
- No migration or configuration change. Rollback is reverting the pull request.

## Assumptions

- "Payment" means paying an invoice, not refunding a return.
- "The log" is the application's standard output.
- "Fails" covers the provider answering `error` and the provider call throwing. A database failure after a successful charge is not covered, because successful payments write nothing.
- Ids are enough for support to find the customer.
- The amount in cents, without a currency, is enough, since the application stores one currency-less amount.

## Open questions

None
