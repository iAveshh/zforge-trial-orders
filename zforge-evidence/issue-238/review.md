# Review: the warehouse of an order over the API

## Result

The call meets all five acceptance criteria for placed orders. It returns five fields, not the four the spec names. The fifth, `hours`, is there because issue 236 made every warehouse answer show the opening hours. The approver must confirm this difference.

## Findings

### 1. The call returns five fields, not four (open, for the approver)

Acceptance criterion 1 of the spec and the first task of the plan name four fields: `id`, `name`, `city` and `phone`. The call returns the whole warehouse, as the single-warehouse call does, so it also returns `hours`. The spec's Assumptions say the fields match that single-warehouse answer, which has carried `hours` since issue 236. Read criterion 1 as "id, name, city, phone and hours". The spec and the plan were not edited, because zforge wrote them as a record. Not changed; open for the approver.

## Acceptance criteria

- AC1: 200 with the warehouse fields. Met with five fields (finding 1). Test "answers the warehouse of a placed order to an admin account, with exactly five keys" in `test/order-warehouse-read.test.ts`.
- AC2: an unknown order gets the same 404 as `GET /api/orders/:id`. Test "answers an unknown order with the same error as GET /api/orders/:id".
- AC3: admin and staff accounts read the warehouse of a placed order. A draft order answers 404 `not_found`, as the approved open question says. Test "answers a staff account the same warehouse for a placed order".
- AC4: a customer gets 403 `not_allowed`, also for its own order. Test "refuses a customer account with 403 not_allowed, also for its own order".
- AC5: the API document lists the call in the Orders table. Test "has an Orders row for the call that names its 404 and 403 answers".

An order not placed yet answers 404 `not_found` with `Warehouse not found`. This is the default of the spec question, which a person settled. The code does that.

## Clashes with the changes merged in

- Issue 236 (opening hours): the call carries `hours`, as 236 requires for every warehouse answer. Its migration `032` is not touched, and this change stores nothing. No clash left.
- Issue 237 (city filter on the warehouse list): the new call does not use the list route, and the two share no names or numbers. No clash.
- `docs/api.md`: main changed the Warehouses rows (issues 236 and 237). The branch keeps those rows and adds its own row directly after `GET /api/orders/:id`. Both fit together. No clash.

## Code

- The change adds one route, one import and one doc row, plus the new test file. No unrelated file is changed, and there is no dead code.
- The route is not marked as open to customers, so the router refuses a customer before the handler runs.
- Malformed ids are refused by the router before the handler runs, as for the other order routes.

## Data

This change writes no data and converts none. For a warehouse without hours, the `hours` value is the empty text that migration 032 gives existing rows. That is the value issue 236 defined, so the data fits the rules that came in.

## Tests

The test script and the build were run on the present code, at HEAD `00d7672`: 159 test files and 2037 tests passed, and the build printed no errors. Zforge runs them again after this run.
