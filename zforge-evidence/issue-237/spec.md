# Find the warehouses of a city over the API (issue-237, #237)

## Problem

The driver app downloads every warehouse and picks out the city itself. The API should answer for one city, so the app receives only the list it needs.

## Goals

- The driver app can ask the API for the warehouses of one city.
- The answer lists only the warehouses of that city, in the same form and order as today.
- City names match whatever their letter case, and whatever spaces surround them.
- A request without a city gets the same answer as today.
- Drivers can read the list on their tablets.

## Non-goals

- The warehouse pages of the web app stay as they are.
- The single-warehouse route and the route that creates a warehouse stay as they are.
- Partial city names, such as "Mill", do not match. Only the full city name does.

## Design

The list route `GET /api/warehouses` reads an optional `city` query parameter from the request, as the product search already does. When the parameter has text after trimming, the route calls a new store function, `listWarehousesInCity`. That function runs `SELECT ... FROM warehouses WHERE lower(btrim(city)) = lower(btrim($1)) ORDER BY id`. The text is a bound parameter, not an `ILIKE` pattern, so `%` and `_` in the city are plain characters. The order stays by id, as the docs call "oldest first".

`listWarehouses` keeps its current behaviour. It is also used by the stock report and the warehouse pages, which must not change. Without the parameter, or with a blank one (`?city=` or only spaces), the list route calls `listWarehouses` as it does today. See Assumptions.

The change touches three things: the list route in `src/warehouses/routes.ts`, the store in `src/warehouses/store.ts`, and `docs/api.md`. In `docs/api.md`, the `## Warehouses` section (about line 141) gets the parameter, and the endpoint text on line 143 says the list can be filtered by `city`. The new test file covers: the match for a city with other letter case and outer spaces; a city that does not match; a city with no warehouse; a blank `city`; a `city` containing `%` or `_`; and the answer without `city`.

No field is added to the answer. The one test that compares the whole list answer with `toEqual` is `test/warehouses.test.ts`, and it calls the list without `city`, so it keeps its form. The other list readers, `test/warehouse-phone.test.ts`, `test/warehouse-by-id.test.ts`, `test/stock-report.test.ts` and `test/warehouses-page.test.ts`, read single fields or the unfiltered list and need no change. No existing test calls the list with `city`. No stored data changes and there is no migration.

## Alternatives

- Keep the filter in the driver app. Rejected: this is the problem the ticket describes.
- A route per city, such as a city path segment. Rejected: it adds a second route for the same list, while a query parameter keeps one route.

## Acceptance criteria

1. `GET /api/warehouses?city=Millbrook` returns only the warehouses in Millbrook, with the same fields and order as without `city`.
2. Letter case and spaces around the city make no difference to the result.
3. A city with no warehouse gives status 200 and an empty list.
4. Without `city`, the answer is the same as before this change.
5. Drivers confirm on their tablets that they can read the list, a check that a person makes and no test covers.
6. A blank `city`, empty or only spaces, gives the same answer as without `city`.

## Risks and rollback

- A city spelled differently, such as "Mill brook", gets an empty list. This is intended: only letter case and outer spaces are ignored.
- Criterion 5 is a check by people on real tablets, before the change is used by drivers. No automated test can show it.
- Rollback: a plain revert of the commit is enough. No stored data changes and no migration exists. The revert also removes the new test file, which is intended.
- The change touches no migration, package file, CI workflow or agent setting, so the risk tier stays low.

## Assumptions

- Application code writes city names only through the seed and the API, and the API trims them on input. Test fixtures set their own values. The match trims the stored side too, so an untrimmed row still matches.
- The order stays by id, as today.
- A blank `city` is treated as if it were left out, and returns every warehouse. A person decided this in the revision request.

## Open questions

None.
