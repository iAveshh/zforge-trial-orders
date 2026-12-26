# Pay several invoices with one payment (issue-131, #131)

## Problem

Some customers pay all their open invoices at once, often not the full sum. Today a payment always takes the whole total of exactly one invoice (`POST /api/invoices/:id/pay`), and the database allows one succeeded payment per invoice, so neither a shared payment nor a part payment can be recorded.

## Goals

- One card charge can cover several invoices of one customer.
- The amount may be less than the open sum and is split in proportion to what is open on each invoice.
- Each invoice shows what was paid and what is still open.

## Non-goals

- Paying money back (the ticket's out of scope). Refunds of returns stay as they are.
- A web screen or form for picking several invoices. Not in this change: the ticket asks for the API call and the invoice page only.
- Customer accounts paying. They keep being refused with 403 `not_allowed`.
- Credit balances, overpayment, or choosing the split by hand.
- Recognising a repeated request. That is a separate ticket.
- Changing the printable invoice made by the invoice service.

## Design

### API

`POST /api/payments` with `{ "cardToken", "amountCents", "invoiceIds" }`, for admin and staff. Success is 200:

```json
{
  "payments": [{ "invoiceId": 1, "amountCents": 3334 }],
  "invoices": [{ "id": 1, "paidCents": 3334, "status": "open" }]
}
```

Both lists hold one entry for every invoice named, in ascending invoice id.

- `cardToken`: as the single payment call reads it (text, at most 200 characters, required).
- `amountCents`: whole number from 1 to the largest safe integer, so that any amount above the open sum answers `too_much`.
- `invoiceIds`: list of 1 to 100 different positive whole numbers up to the largest id.

Refusals are checked in this order and the first case that applies gives the answer. In each of them nothing is charged or saved. The open sum is what is open on all named invoices together.

| Order | Case | Answer |
|---|---|---|
| 1 | Bad or missing field, empty or too long list, repeated id | 400 `invalid_input` |
| 2 | An id names no invoice | 404 `not_found` |
| 3 | Invoices of more than one customer | 409 `mixed_customers` |
| 4 | `amountCents` above the open sum. This includes every request that reaches this check and names only fully paid invoices, because their open sum is 0 and the smallest valid amount is 1 | 409 `too_much` |
| 5 | `amountCents` not above the open sum, and at least one named invoice has nothing open (so the request names paid and open invoices together) | 409 `already_paid` |

A declined card gives 409 `payment_declined` and a provider failure 502 `payment_failed`, as today. The attempt is recorded on each invoice that had a share, and no invoice changes.

### Split

With `A` the amount, `o_i` the open cents of invoice `i` and `S` their sum: each invoice first gets `floor(A * o_i / S)`. The cents left over (fewer than the number of invoices) go one each to the invoices with the largest remainders, ties to the lower id. The shares add up to `A` exactly and no share exceeds `o_i`. Integer arithmetic (`BigInt`) is used, so there is no rounding drift. This is a pure function with its own tests.

A very small amount can give an invoice a share of 0. It is listed with `amountCents` 0, and no payment row is stored for it.

### Data

- Migration `021`: drop the unique index `payments_one_success` and add a plain index on `payments (invoice_id)`.
- A shared payment is one `payments` row per invoice with a share, all with the same provider reference.
- Paid cents of an invoice are the sum of its succeeded payments; open cents are the total minus that. No new column, so existing paid invoices are correct without a backfill.
- Status stays `open` or `paid`. It becomes `paid` when nothing is open.
- The invoices are locked (`FOR UPDATE`, in ascending id) for the whole check, charge and record, so two payments of the same invoice take turns and cannot together pay more than is open. The succeeded payments are summed in a separate statement after the lock is held, never in the locking statement, so a payment that waited sees what the other one recorded. Both payment calls do this.
- An invoice with status `paid` has nothing open, whatever its payment rows say.

### Existing single payment

`POST /api/invoices/:id/pay` and its form charge the open cents, not the total. For an invoice with no earlier part payment this is the same as today. Its answer keeps its shape, and a paid invoice still answers 409 `already_paid` there.

### Invoice page

Below the total it shows `Paid` and `Open`, for staff and customers. The pay form and its button use the open amount. The payments list stays and shows each invoice's own share.

### Documentation

`docs/api.md` (the new call, the new codes `too_much` and `mixed_customers`, the order of the refusals, and the new call added to the existing error rows it shares) and `README.md` (the sentence that one payment pays one whole invoice).

## Alternatives

- A parent table for the charge with allocation rows under it: clearer for reporting and a later payments screen, but it means moving existing payments. The shared provider reference is enough for what is asked.
- A `paid_cents` column on `invoices`: cheaper to read, but a second source of truth that needs a backfill.
- Filling the oldest invoice first: common in bookkeeping, but the ticket asks for a proportional split.

## Acceptance criteria

1. `POST /api/payments` with `tok_ok`, `amountCents` 10000 and three invoices of one customer charges the card once: the stored rows share one provider reference and add up to 10000.
2. The split is proportional to the open cents, with leftover cents by largest remainder and ties to the lower id; earlier part payments are taken into account.
3. The answer has `payments` (`invoiceId`, `amountCents`) and `invoices` (`id`, `paidCents`, `status`) with one entry for each invoice named.
4. An invoice becomes `paid` exactly when nothing is open, and stays `open` otherwise.
5. An amount above the open sum of the named invoices of one customer answers 409 `too_much`; nothing is charged or saved.
6. Invoices of different customers answer 409 `mixed_customers`; nothing is charged or saved.
7. A bad field or repeated id answers 400 `invalid_input` and an unknown invoice 404 `not_found`. An otherwise valid request that names only fully paid invoices of one customer answers 409 `too_much`, for every valid amount (1 or more). A request that names fully paid and open invoices of one customer answers 409 `already_paid` when the amount is not above the open sum, and 409 `too_much` when it is above. In all these cases nothing is charged or saved.
8. A declined card answers 409 `payment_declined` and a failing one 502 `payment_failed`; the attempt is recorded and no invoice's paid cents or status changes.
9. Payments sent at the same time for the same invoices, through either payment call or both, never pay more than the open sum.
10. `POST /api/invoices/:id/pay` on a partly paid invoice charges only the open cents and marks it `paid`.
11. The invoice page shows the paid and the open amount, and its pay button shows the open amount.
12. A customer account calling `POST /api/payments` gets 403 `not_allowed`, and without a session the answer is 401 `sign_in_required`.

## Risks and rollback

- This changes how money is charged and changes the database. The tier is high.
- Sending the same part payment twice now charges twice while enough is open. Today the second try is refused as `already_paid`. Recognising a repeated request is left to a separate ticket.
- The charge happens inside the database transaction, as today. If the commit fails after a successful charge, the charge is not recorded.
- Rollback: fixing forward is preferred. A plain revert does not work, because the application refuses to start when an applied migration file is missing; a rollback must keep the `021` file and revert only the code.
- The old code charges the whole total of an open invoice, so after any part payment exists, a code-only rollback would overcharge those invoices. Before it, find open invoices with succeeded payments and settle them or block their payment. The dropped unique index cannot be restored once an invoice has two succeeded payments. An old instance still running during the deploy has the same overcharge risk.

## Assumptions

Settled by the requester:

- A repeated request (for example a double submit) is handled in a separate ticket, not here.
- A web screen for paying several invoices is not part of this change.
- A return on a partly paid invoice does not lower what is open. A refund still works only when the invoice is paid (`docs/api.md`, "Returns"); a partly paid invoice answers `not_paid`.
- A request that names a fully paid invoice among open ones is refused as a whole: `already_paid`, or `too_much` when the amount is above the open sum.

Assumed by this spec:

- `invoiceIds` of one invoice is allowed, which gives a part payment of a single invoice through the new call.
- A different-customers request is a conflict (409) with the new code `mixed_customers`; the ticket names no code.
- Success answers 200, like the existing payment call.
- The open sum is the invoice totals minus succeeded payments; returns and refunds do not lower it.

## Open questions

None
