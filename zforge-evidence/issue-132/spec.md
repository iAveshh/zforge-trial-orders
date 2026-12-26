# Get one order by its id (issue-132, #132)

## Problem

A tool that needs one order has to load the whole list with `GET /api/orders`, and the list answers have no lines. The API has no call that reads a single order.

## Goals

- One order can be read through the API, with its lines, shipment and invoice id.
- The call answers in the same shape as the other order calls, and is described in `docs/api.md`.

## Non-goals

- Changing an order.
- Changing the list answers, the CSV, the web pages or the shape of an order answer.
- New fields, such as totals.

## Design

Add `GET /api/orders/:id` to `orderRoutes` in `src/orders/routes.ts`. It answers 200 with the order that the existing `getOrder` returns, unwrapped, exactly as `POST /api/orders/:id/place` and the other order calls do: the summary fields, `deliveryNote`, `invoiceId`, `invoiceNumber`, `lines` and `shipment` (`null` until shipped). No new query, store function or migration.

Who may call it: every signed-in role, by the rule that already covers reading orders.

Settled: a customer account may call this, for its own orders only. The requester confirmed it on the revision of this spec, and it follows criterion 3 of issue #49: "A customer sees their own orders and invoices, in the API and on the pages, and nothing else. An order or invoice of somebody else answers 404, as if it did not exist."

- `admin` and `staff` read any order.
- `customer` reads only its own orders. The route is marked `customerAllowed` and checks `assertOrderOf` before reading, as the order page `GET /orders/:id` does. Another customer's order answers 404 `not_found` with the same body as an unknown id.
- Without a session the answer is 401 `sign_in_required`, from the existing gate.

An id that is not a positive whole number within range matches no route. It keeps the existing behaviour: 404 `not_found` for admin and staff, 403 `not_allowed` for a customer.

`docs/api.md` changes: the table in the Orders section gains a row for the call (body: none), under the paragraph that already describes the order answer; the access rule lists `GET /api/orders/:id` among the customer's calls; the `not_found` and `internal_error` rows of the Errors table name it.

Tests: new API tests for the criteria below. The typed lists of customer routes in `test/access-gate.test.ts` and `test/access-customer.test.ts` gain the new route (ten becomes eleven).

## Alternatives

- Admin and staff only. Smaller access change, but a customer can already read the list and the page of its own orders, and issue #49 gives a customer its own orders in the API. Rejected.
- Put lines into the list answers. It changes existing answers, still makes a tool load every order, and is not what the ticket asks.
- Wrap the answer as `{ "order": ... }`. The other order calls return the order unwrapped.

## Acceptance criteria

1. `GET /api/orders/:id` by an admin or staff account answers 200 with the order: for a shipped order the body equals the body `POST /api/orders/:id/ship` returned; after invoicing, `invoiceId` is the id of the created invoice; for a draft, `shipment` and `invoiceId` are `null` and `lines` holds its lines.
2. An unknown id answers 404 with error code `not_found`.
3. A customer account gets 200 for its own order, and for another customer's order the same 404 `not_found` answer as for an unknown id.
4. Without a session the call answers 401 `sign_in_required`.
5. `docs/api.md` describes the call, lists it in the customer access rule and names it in the `not_found` and `internal_error` error rows.

## Risks and rollback

- Access control: the call adds one route that a customer account may use. A missing ownership check would expose other customers' orders, so criterion 3 is tested. This touches authorisation; a person who wants the high tier for that can label the ticket `risk:high`.
- A customer sees some fields in JSON that the order page does not show, such as `productId`, `weightGrams`, `agreedPrice` and `normalPriceCents` of its own order lines. The invoice page shows the agreed and normal price for invoiced orders only, so for a draft or placed order this call shows a customer `agreedPrice` and `normalPriceCents` for the first time.
- No data change and no migration. Rollback is reverting the pull request.

## Assumptions

- "As the other order calls do" means the same unwrapped order object.

## Open questions

None
