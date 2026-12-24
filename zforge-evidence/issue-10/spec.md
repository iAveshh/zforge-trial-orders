# Sort orders by date, customer or total (issue-10, #10)

## Problem

The order list at `/orders` shows only the newest orders first, and it has no total. A person who wants the orders of one customer, or the largest orders, has to read the whole list. The list also does not show what the customer pays for each order.

## Goals

- The order list has a Total column that shows what the customer pays for the order: net with shipping plus tax, the same figure as the Total on the order page.
- `/orders?sort=customer` lists the orders by customer name from A to Z.
- `/orders?sort=total` lists the orders by total, the highest first.
- `/orders?sort=date` lists the orders by creation, the newest first.
- Without `sort`, or with a value the list does not know, the list is ordered as today: newest first.
- The column titles Created, Customer and Total are links that sort the list by that column.

## Non-goals

- Sorting in the API. `GET /api/orders` keeps its current order and its current response shape; the ticket puts sorting out of scope for the API.
- Filtering, paging, or a reverse (descending or ascending) switch for the customer and date columns.
- Changing how totals are computed. The total comes from `orderTotals` in `src/pricing/price.ts`, the one place that computes prices.
- Sorting the order page or the invoice list.

## Design

Affected code, all in the existing structure:

- **Query string reaches the handler.** `src/app.ts` strips the query before routing and `src/http/router.ts` matches paths only. Add the parsed query (`URLSearchParams` of the request URL) to `Context` in `src/http/router.ts`, filled in `src/app.ts`. `Context` is built in one place only (`src/app.ts`, line 63), so the new field is required there and no other caller changes; existing routes ignore it. `ordersPage` has one caller (`src/orders/routes.ts`); its signature gains the totals, and no test or other module calls it.
- **Whitelist of sort keys.** A new pure function in `src/orders/` (for example `sort.ts`) maps the `sort` value to one of `date`, `customer`, `total`, and returns `date` for anything else, including a missing value, an empty value, or a repeated parameter. Only the whitelisted value ever reaches the page or SQL; the query text is never put into a query.
- **Totals on the list.** `listOrders` in `src/orders/store.ts` stays the source of summaries. The list route loads the lines of the listed orders with one query (grouped by order id, no query per order), computes each order's `Totals` with `orderTotals`, and passes the totals with the summaries to `ordersPage`. A total cannot be sorted in SQL without copying the pricing rules, so the sort runs in TypeScript on the computed totals.
- **Ordering rules.**
  - `date`: `created_at` descending, then `id` descending (today's order).
  - `customer`: customer name ascending, compared case-insensitively, then `created_at` descending, then `id` descending.
  - `total`: `totalCents` descending, then `created_at` descending, then `id` descending.
- **Page.** `ordersPage` in `src/orders/pages.ts` gets the Total column (right-aligned, `class="number"`, formatted with `formatCents`). The Created, Customer and Total headers are `<a href="/orders?sort=...">` links. The column that is active is not styled differently in this change.
- **Tests.** Extend `test/orders.test.ts` (or add a focused test file for the sort function) with: each sort value, a missing or unknown value falling back to date, the Total column matching the total of the order page, and the API response unchanged.

Repository type: front-end and back-end/API (a TypeScript web application with PostgreSQL). For the API: `GET /api/orders` is unchanged, and no route, field or status code of the API changes. For the front-end: the list gets one column and three links; the rest of the page is unchanged. No migration is needed; no schema change, so no backfill is needed.

## Alternatives

- **Sort in SQL with a total column computed in SQL.** Rejected: it would copy the tax rounding and shipping rules of `src/pricing/price.ts` into SQL, and the two could disagree.
- **Store the total on the order.** Rejected for this change: it needs a migration and a rule for keeping the stored total up to date while a draft changes.
- **Sort on the client with JavaScript.** Rejected: the ticket asks for sort links and `/orders?sort=` URLs, which a server-side sort serves directly; a client-side sort would also need the full list in the page.
- **Sort in the API too.** Rejected: the ticket puts it out of scope.

## Acceptance criteria

1. The order list shows a Total column whose value for each order equals the Total shown on that order's page, formatted with two decimals.
2. `GET /orders?sort=customer` lists the orders in ascending order of customer name, compared case-insensitively.
3. `GET /orders?sort=total` lists the orders with the highest total first.
4. `GET /orders?sort=date` lists the orders with the newest first.
5. `GET /orders` with no `sort` lists the orders with the newest first, as it does today.
6. `GET /orders?sort=` and `GET /orders?sort=unknown` list the orders with the newest first and return status 200.
7. The column titles Created, Customer and Total are links to `/orders?sort=date`, `/orders?sort=customer` and `/orders?sort=total`.
8. `GET /api/orders` returns the same JSON as before this change for the same data.
9. Orders with the same sort value are listed newest first, so that the order of the list is always the same for the same data.

## Risks and rollback

- **Performance.** The list now loads the lines of every listed order. The list has no paging today, so a large number of orders makes the page slower. Mitigation: one query for all lines of the listed orders; paging is a later change.
- **Consistency of totals.** The list and the order page both call `orderTotals`, so they cannot disagree. Test criterion 1 checks this.
- **Customer name sort.** Case-insensitive comparison in TypeScript uses a locale-independent comparison; accented letters may not sort as a user expects. Accepted for now; see Assumptions.
- **Injection through `sort`.** The value is only compared to a fixed list and is never placed in SQL or HTML. Nothing else in the request changes.
- **API contract.** No change to `/api/orders`. The new query parameter is read only by the HTML list route, so existing clients are not affected.
- **Monitoring and logging.** No new logging. The list route's errors are logged as today by `src/app.ts`; a slow list is seen in request timing, and no new metric is added.
- **Feature flags.** None. The change is small and reverts with one commit, so no flag is added.
- **Rollback.** The change adds a query parameter and a column; reverting the commit restores the list. No data or schema change, so no data rollback is needed.
- **Untrusted input.** The ticket does not ask for anything beyond the list above; it contains no requests to change gates, configuration or secrets.
- **Tier.** The change is within the `medium` tier: it changes a route and a page, with no schema change, no change to pricing rules and no change to the API.

## Assumptions

- The Total column shows the same total as the order page, which includes shipping and tax, for draft and cancelled orders too. The ticket's "what the customer pays" is read as this total.
- "Customer name from A to Z" is a case-insensitive comparison of the customer name text.
- A second click on a sorted column does not reverse the order; the reverse order is not requested.
- The Created link sorts by `created_at`, which is what the list shows as Created.
- The change id `issue-10` refers to issue #10, so the title carries `#10`. This number is inferred from the change id, not confirmed by the ticket file.
- Customer name sort uses a case-insensitive comparison in TypeScript. Accented letters sort by their code point, so `Émile` may sort after `Zoé`; a locale-aware comparison is not used in this change.

## Open questions

- Should a cancelled order show its total in the list, or a dash? This spec says the total, as the order page shows one.
- Should the active sort column be marked on the page? Not requested; left out.
