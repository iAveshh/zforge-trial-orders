# Keep the opening hours of a warehouse (issue-236, #236)

## Problem

Drivers stand at a closed gate. Nobody can look up when a warehouse is open, so the staff cannot tell them.

## Goals

- Staff see the opening hours of a warehouse on that warehouse's page.
- A warehouse can be added through the API with its opening hours.
- Every warehouse answer of the API shows the opening hours.
- A warehouse without opening hours shows the line "Opening hours: not given" on its page.

## Non-goals

- The form on the warehouse page does not change. Staff cannot yet enter hours there.
- The opening hours of an existing warehouse cannot be changed. This needs a later change.
- The hours are not checked for a format. Any text up to 60 characters is kept.
- Hours for each weekday, or several opening periods in one day, are not modelled.

## Design

The hours are one short text, stored the same way as the phone number of a warehouse (migration 025).

- `db/migrations/032_warehouse_hours.sql` (new): adds a `hours` text column to `warehouses`, `NOT NULL DEFAULT ''`, so existing warehouses get the empty text. 032 is the next free number after 031.
- `src/warehouses/store.ts`: `hours` is read from the request as optional text of at most 60 characters. It is added to the three queries that return a warehouse and to the insert.
- `src/warehouses/pages.ts`: the page of one warehouse shows the hours in a line under the piece count. With no hours, the line reads "Opening hours: not given".
- `src/warehouses/routes.ts`: no change. The routes already return what the store returns.
- `docs/api.md`: the description of `GET /api/warehouses`, `POST /api/warehouses` and `GET /api/warehouses/:id` names `hours`. Their examples gain the field.

Tests that compare a whole warehouse answer with `toEqual` break when the field is added. A search for the phone field found them. They get `hours: ''` in their expected values:

- `test/warehouses.test.ts` (lines 42 and 50)
- `test/warehouse-by-id.test.ts` (lines 30 and 41)
- `test/warehouses-page.test.ts` (line 50)
- `test/stock-report.test.ts` (lines 7 and 8, typed fixtures)

New tests follow `test/warehouse-phone.test.ts` and `test/warehouse-phone-migration.test.ts`: one for the API, one for the page, one for the migration.

Only the three warehouse endpoints return a whole warehouse. Orders (`src/orders/store.ts`), products (`src/products/store.ts`), transfers (`src/transfers/store.ts`) and reports (`src/reports/`) read only the warehouse name, in a query that selects `w.name` or `warehouseName`. They do not change.

`test/stock-report.test.ts` types its fixtures as `Warehouse[]` (line 6). Adding `hours` to the type makes those two fixtures fail the type check until they get `hours: ''`.

## Alternatives

- A separate table of opening periods. Rejected: the ticket asks for a text that staff can read, and a table adds a form and rules that nobody asked for.
- Validating the format, for example `Mon-Fri 7:00-16:00`. Rejected for now: the ticket only sets a length limit, and the phone number has no format check either.

## Acceptance criteria

1. `POST /api/warehouses` without `hours` stores the empty text, and the answer shows `"hours": ""`.
2. `POST /api/warehouses` with `hours` of up to 60 characters stores that text and returns it.
3. `POST /api/warehouses` with `hours` longer than 60 characters, or not text, is refused as invalid input and adds no warehouse.
4. Each answer of `GET /api/warehouses` and `GET /api/warehouses/:id` holds `hours` for every warehouse.
5. The page of one warehouse shows its opening hours as typed, in a line under the piece count.
6. A warehouse that existed before the change has the empty text as its hours.
7. The page of a warehouse with empty hours shows the line "Opening hours: not given".
8. `docs/api.md` names `hours` in the three warehouse endpoints.

## Risks and rollback

- Migration risk: the new file adds one column with a default, so existing rows are safe. The server runs every pending migration in number order before it starts (`src/server.ts`). A failed migration stops startup, so the new code never runs without the column.
- Rollback: a plain revert of the commit deletes `db/migrations/032_warehouse_hours.sql`. That is a wrong rollback, because the database may already have the column. Revert the code and keep the migration file. Undoing the column later takes a new migration; there are no down files.
- The answers of the API gain a field. A client that compares whole answers breaks. The tests listed under Design are updated in the same change.
- The tier is low by label. The change is small in code, but it adds a migration, so it is not a small ticket.

## Assumptions

- The hours are free text, as the phone number is. The server trims them before storing, as it does for the phone number.
- The name of the new field is `hours`, as the ticket writes it.
- The page shows the hours as text under the piece count. Its layout is otherwise unchanged.
- The migration file stays in `db/migrations` once it has run. Tests that compare whole warehouse answers are the ones listed under Design.

## Open questions

- What does the page of a warehouse without hours show? **If you approve:** it shows the line "Opening hours: not given", so an empty line cannot be read as open.
