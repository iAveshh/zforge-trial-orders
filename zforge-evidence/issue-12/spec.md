# Describe the order API errors in the docs (issue-12)

## Problem

`docs/api.md` lists the API calls but says nothing about what can go wrong. People who use the API have to read `src/` to learn which error codes exist, which HTTP status each one carries, when it happens and which call returns it.

## Goals

- `docs/api.md` describes the error body the API sends and every error code the API can return.
- For each code, the docs give the HTTP status, when it happens and which calls return it.
- What the docs say matches what the code does today.

## Non-goals

- No change to the API, its routes, its bodies or its status codes. The ticket's "Out of scope" asks for this.
- No change to the HTML pages and form routes. Their errors show as error pages, not JSON, and are not part of the API reference.
- No change to the error handling code in `src/`.

## Design

Only `docs/api.md` changes. A new `## Errors` section is added after `## Invoices`. The existing sections keep their text.

The section starts with the error body. Every failing `/api/` call answers with the status and this JSON, as built in `src/app.ts` (`failure`):

```json
{ "error": { "code": "wrong_status", "message": "An order that is draft cannot become shipped" } }
```

Then a table with one row per code: code, HTTP status, when it happens, and the calls that return it. The codes and statuses come from `src/http/errors.ts` and the places that throw them (`src/app.ts`, `src/http/router.ts`, `src/http/body.ts`, `src/http/input.ts`, `src/orders/store.ts`, `src/invoices/store.ts`, `src/invoices/service.ts`, `src/products/store.ts`).

Each call in the table is written in full, as `METHOD /path`, the same form as the Orders and Invoices tables in `docs/api.md`. The `not_found` row names the calls that look up a record, and says separately that the router also returns it for a path that does not exist, a wrong method, or an `:id` that is not a positive whole number.

| Code | Status | When it happens | Calls |
|---|---|---|---|
| `invalid_input` | 400 | The body is not JSON or not a JSON object, or a field is missing, not of the right type, too long or out of range. Customer email must look like an address. | every call with a body |
| `too_large` | 413 | The body is over 100 kB. | every `POST` |
| `foreign_origin` | 403 | The `Origin` header names another site, or is not a valid URL. | every `POST` |
| `not_found` | 404 | The customer, product, order or invoice named does not exist. Also when the path does not exist, the method is wrong, or the `:id` is not a positive whole number (any call). | `POST /api/orders` (customer), `POST /api/orders/:id/lines` (order or product), `POST /api/orders/:id/place` (order), `POST /api/orders/:id/cancel` (order), `POST /api/orders/:id/ship` (order), `POST /api/orders/:id/invoice` (order), `POST /api/invoices/:id/pay` (invoice) |
| `code_taken` | 409 | Another product already has the code. | `POST /api/products` |
| `wrong_status` | 409 | The order cannot move to the new status, or the order is not placed or shipped when it is invoiced. | `POST /api/orders/:id/place`, `POST /api/orders/:id/cancel`, `POST /api/orders/:id/ship`, `POST /api/orders/:id/invoice` |
| `no_lines` | 409 | The order has no lines. | `POST /api/orders/:id/place` |
| `not_draft` | 409 | Lines are added to an order that is not a draft. | `POST /api/orders/:id/lines` |
| `invoiced` | 409 | The order has an invoice, so it cannot be cancelled. | `POST /api/orders/:id/cancel` |
| `not_enough_stock` | 409 | Stock of a product is less than the order needs. Nothing is shipped. | `POST /api/orders/:id/ship` |
| `already_invoiced` | 409 | The order already has an invoice. | `POST /api/orders/:id/invoice` |
| `already_paid` | 409 | The invoice is already paid. | `POST /api/invoices/:id/pay` |
| `payment_declined` | 409 | The card was declined. The attempt is still recorded as declined. | `POST /api/invoices/:id/pay` |
| `invoice_service_unavailable` | 502 | The invoice service did not answer within 5 seconds, answered with an error, or sent an answer that cannot be read. Nothing is saved. | `POST /api/orders/:id/invoice` |
| `totals_differ` | 502 | The invoice service computed other totals. Nothing is saved. | `POST /api/orders/:id/invoice` |
| `payment_failed` | 502 | The payment provider failed. Nothing is paid. The attempt is still recorded with status `error`. | `POST /api/invoices/:id/pay` |
| `internal_error` | 500 | Any other failure. | every call |

## Alternatives

- Document the errors as prose under each call. Rejected: the same codes repeat across calls, and a single table is easier to check against the code.
- Generate the table from the source. Rejected: no generator exists in the repository, and the change is small enough to write by hand.
- Also document the HTML form routes. Rejected: they are not the API and the ticket asks about the API.

## Acceptance criteria

1. `docs/api.md` has a section titled `## Errors` that shows the error body `{ "error": { "code", "message" } }`.
2. The section lists each of the 17 codes the API can return (`invalid_input`, `too_large`, `foreign_origin`, `not_found`, `code_taken`, `wrong_status`, `no_lines`, `not_draft`, `invoiced`, `not_enough_stock`, `already_invoiced`, `already_paid`, `payment_declined`, `invoice_service_unavailable`, `totals_differ`, `payment_failed`, `internal_error`) exactly once.
3. For each code the section gives the HTTP status, when it happens and the calls that return it, and each status matches the value the code is thrown with in `src/`.
4. Each call that can return a code lists it: every call in the rows is written in full as `METHOD /path` (for example `POST /api/orders/:id/place`, not `place`), the same form as the Orders and Invoices tables in `docs/api.md`.
5. The `not_found` row names the calls that return it for a missing customer, product, order or invoice, and says that a path that does not exist, a wrong method or an `:id` that is not a positive whole number also returns it.
6. The only file changed is `docs/api.md`; no file under `src/`, `test/`, `zforge.yaml` or `.zforge/` changes.
7. The existing text of `docs/api.md` is unchanged apart from the added section.
8. `bash scripts/test.sh` passes.

## Risks and rollback

- The table can drift from the code when a later change adds or renames a code. Mitigation: each row names where the code is thrown, so a reviewer can check both together. This is documentation only.
- A wrong status or call in the table misleads readers. Mitigation: acceptance criteria 2 to 5 are checked against the source before verify.
- Rollback: revert the commit that changes `docs/api.md`. Nothing else depends on it.
- The ticket text and the feedback contain no requests to change gates, config or rules; nothing in them needed to be declined.
- The change touches only `docs/`, so the tier stays `low`.

## Assumptions

- The reference covers the `/api/` calls. The HTML pages use the same codes, shown as error pages, and are not listed.
- The 5-second timeout in `src/invoices/service.ts` is the only timeout that applies to the invoice service.
- The statuses of the 400, 404 and 409 codes were checked in `src/http/errors.ts`. The statuses of the other codes (403, 413, 500, 502) and the calls in the table are the requester's report, to be checked against the throwing code before verify.

## Open questions

- None
