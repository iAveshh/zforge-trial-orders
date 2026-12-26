# Keep the chosen sort when filtering or searching the order list (issue-136, #136)

## Problem

The ticket says that working with orders "feels clumsy" and that orders should be "better". It names no task, page or other tool, and has no acceptance criteria. This spec is therefore an interpretation: it proposes one small fix for a problem that can be seen in the code, for the requester to confirm or redirect.

On the order list (`/orders`), a chosen sort is lost as soon as the list is narrowed. A user who sorts by Total and then clicks a status link (All, Draft, Placed, Shipped, Cancelled), or submits the customer search, gets the list in date order again. The status links are built without the sort (`statusLinks` in `src/orders/pages.ts`), and the search form sends the status and the search text only. The column header links and the page links already keep the other choices, so the list behaves inconsistently.

## Goals

- A sort chosen on the order list stays in place when the user changes the status filter or searches by customer.

## Non-goals

- A redesign of the order list or the order page.
- New columns, sort keys, a reverse sort order or a mark on the active sort column.
- Changes to the API, the CSV export, the order actions, totals, the database or who may see which order.
- Remembering the sort between visits; it stays in the address only.

## Design

Change the order list page only.

- `src/orders/sort.ts`: add a way to read the sort the user actually asked for: one of `date`, `customer`, `total`, or none when `sort` is missing, unknown or repeated. `parseSort` keeps its current result (`date` in those cases).
- `src/orders/routes.ts`: the `GET /orders` handler passes that optional value to `ordersPage`. The rows are still sorted with `parseSort`.
- `src/orders/pages.ts`: `ordersPage` takes the value as a new optional parameter, so that existing callers keep working. The status links, including All, carry it, together with the customer search as today. The search form sends it in a hidden field, next to the hidden `status` field.

Only a value from the fixed list of sort keys reaches the page. Neither the status links nor the search form carries `page`, so a new filter or search still starts at page 1. This is a web application change with no schema, migration or configuration change.

## Alternatives

- Show a total for each line on the order page, which shows quantity and unit price only. A possible next change, but it adds information rather than removing a step, and needs a decision on whether the line total includes tax.
- Move the add-line form on the order page next to the lines table. A matter of layout taste without knowing which step feels clumsy.
- A broad redesign of the order pages. Rejected: the ticket gives nothing to design against or to test.
- Change nothing until the requester gives details. This stays possible: the spec gate waits for a person, who can ask for a different scope.

## Acceptance criteria

1. On `/orders?sort=total`, each of the status links Draft, Placed, Shipped and Cancelled keeps `sort=total` and sets its status.
2. On `/orders?sort=total&status=placed`, the All link keeps `sort=total` and has no `status`, the Draft, Shipped and Cancelled links keep `sort=total` with their own status, and Placed stays plain text.
3. Criteria 1 and 2 also hold for `sort=customer` and `sort=date`.
4. On a sorted page with a customer search, the status links keep both the sort and the search.
5. On a page with a valid sort, the search form sends that sort, and also the active status when there is one.
6. On `/orders` with no `sort`, with an unknown or empty value, or with `sort` given more than once, the status links and the search form carry no sort.
7. No status link and no search form field carries `page`.
8. A customer account still sees only its own orders, with the same sort behaviour and still no "New order" link.
9. `GET /api/orders` and `GET /api/orders.csv` answer as before.

## Risks and rollback

- Low risk: a read-only change to one page. No data is written and no access rule changes. The tier in the run prompt, medium, fits.
- Acceptance criterion 2 of the issue-89 spec (status filter) gives the status links without a sort. This change extends it for lists with a valid `sort`; without one, the links stay as they are.
- Main risk: the requester meant something else by "better". The spec gate is the place to say so.
- Rollback: revert the commit. Nothing is stored.

## Assumptions

- The requester is content with a first, small improvement to working with orders. This scope is the agent's choice, not something the ticket asks for.
- Losing the sort looks unintended: the issue-89 spec gives the status links without a sort but does not discuss a sorted list, and it keeps the filter when sorting.

## Open questions

- Which task with orders feels clumsy: finding an order, creating one, adding lines, shipping, invoicing or returns?
- Which other tool does it better, and what does it do differently?
- Is this first change wanted, or should the spec be redrafted around the answers above?
