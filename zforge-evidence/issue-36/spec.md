# Customer prices: web page (issue-36, #36)

## Problem

Price lists can only be changed through the API (`/api/price-lists`, `/api/customers/:id/price-list`). The office, which works in the browser, cannot see or change price lists there, and cannot give a customer a price list from the customer page.

## Goals

1. A page at `/price-lists` shows all price lists and has a form to add one.
2. A page at `/price-lists/:id` shows the prices of one list beside the normal prices of the products, in money (for example `5.90`), and has a form to set the price of a product on the list in money.
3. The page of a customer (`/customers/:id`) shows the customer's price list and has a form to choose a price list for the customer, or none.

## Non-goals

- Deleting price lists (the ticket puts this out of scope).
- A "Price list" column or any price list display in the customers list (`/customers`); the choice is on the customer page only.
- Any change to the API, its routes, its validation or its error codes, and to `docs/api.md`. The API stays in whole cents.
- Any change to how order prices are computed.
- Removing a price from a list in the browser. The form sets or changes a price only.
- A schema change: the tables `price_lists`, `price_list_prices` and the column `customers.price_list_id` already exist (migration `006_price_lists.sql`).

## Design

The change adds HTML pages and form routes to the existing modules. No new dependency, no migration.

- `src/price-lists/pages.ts` (new): the two price-list pages, built with the `html` template and `layout` like `src/customers/routes.ts`. Every value is escaped by the template. Money is shown with `formatCents` from `src/shared/text.ts`, as the products and order pages do.
- `src/price-lists/store.ts`: exports `getPriceList(pool, id)` (the existing `loadPriceList` behind the existing `checkId`, so an unknown id is `not_found`) and `listPriceListNames(pool)` (id and name of every list, for the select on the customer page).
- `src/price-lists/routes.ts`: adds
  - `GET /price-lists` (page), `GET /price-lists/:id` (page, via `getPriceList`);
  - `POST /price-lists` (form, reads `name` with `readPriceListName`, calls `addPriceList`, redirects 303 to `/price-lists`);
  - `POST /price-lists/:id/prices` (form, reads `productId` and `price`). Form values arrive as strings, so neither field goes to `readPrice` directly (it refuses strings). `productId` is converted with `formWhole` and checked with `readWhole` (`min` 1, `max` `MAX_ID`). The amount in `price` is converted with `parseHundredths` from `src/shared/text.ts`, as `fromForm` in `src/products/routes.ts` does for the "Add a product" form: `5.90` becomes 590. If `parseHundredths` returns NaN, the route throws `invalid` with the message "Price must be an amount such as 5.90", so the browser never sees a cents message. The result is then checked by `readWhole` with `min` 0 and `max` 10000000, with the message "Price must be at most 100000.00". The route then calls `setPrice`, and redirects 303 to `/price-lists/:id`. An unknown product makes `setPrice` answer `not_found` (404), as the store already does.
  The existing `/api/...` routes and their readers stay as they are.
- The price-list page shows every product from `listProducts` with its code, name, normal price (`products.price_cents`, shown with `formatCents`) and the list price (shown with `formatCents`), or a dash when the list has no price for it. The form has a product select (value: product id), a text input for the amount with `inputmode="decimal"` and a placeholder such as `5.90`, and a submit button. Server validation stays the authority: an amount that `parseHundredths` cannot read, or one out of range, is refused with `invalid_input`.
- `src/customers/routes.ts`:
  - the customer page gets a form with a select of all price lists (names from `listPriceListNames`) plus a "No price list" option (value empty), posting to a new form route `POST /customers/:id/price-list` (next to the existing `POST /api/customers/:id/price-list`, which is unchanged). The route maps the empty value to `null` itself, converts a number with `formWhole` and checks it with `readWhole` (`min` 1, `max` `MAX_ID`) before the store call, because `setCustomerPriceList` does not refuse NaN. It calls `setCustomerPriceList` and redirects 303 to `/customers/:id`. `readPriceListId` is not changed.
  - the customers page (`/customers`) is not changed.
- `src/web/layout.ts`: a "Price lists" link in the navigation between Products and Customers.
- Form posts pass through the existing origin check and body reader. Errors (`name_taken`, `not_found`, `invalid_input`) reach the browser through the existing `errorPage` path, so no new error handling is needed.
- Tests: the existing test command (`bash scripts/test.sh`) covers the new pages and form routes against the test database: a list page shows the lists, a list page shows normal and list prices in money (for example `5.90`), adding a list and a price redirects, a name differing only by case or surrounding spaces is refused, an amount that is not money (for example `abc` or `5.901`) shows an error page with the money message and changes nothing, an amount out of range (for example `100000.01`) shows an error page with the money message and changes nothing, a non-numeric `productId` shows an error page and changes nothing, an unknown product shows a 404 page and changes nothing, a product with no list price shows a dash, an unknown list is 404, a list name containing `<` is shown escaped, the customer page sets and clears a price list (form strings, including the empty value), the customer page shows the current list selected and "No price list" selected when the customer has none, and an unknown customer on the customer form is 404. The navigation link is checked on the list page.

Repository type: TypeScript web application with a JSON API and server-rendered pages, one PostgreSQL database. Deploy is the existing sandbox deploy; this change adds no service.

## Alternatives

- Only a JSON-driven client page that calls `/api/price-lists`: rejected, because the office would need a second front end and the server-rendered pages already cover the other screens.
- Editing prices inline in one table on the list page: rejected for this version; one form per price matches the API and keeps the change small.
- Choosing the price list in the customers table (one select per row, or a name column): rejected for this version; the ticket allows choosing on the customer page, and the requester asked to keep the customers list as it is.
- Entering and showing whole cents on these pages: rejected after the revision request; the office works in money, and the products and order pages already show money.

## Acceptance criteria

1. `GET /price-lists` answers 200 with an HTML page listing every price list (name, linked to its page) and a form that adds a price list by name.
2. Submitting the add form creates the list and answers with a redirect to `/price-lists`; a name already used by another list (ignoring case and surrounding spaces) shows an error page with the message of `name_taken` and adds nothing.
3. `GET /price-lists/:id` answers 200 with an HTML table of every product showing its normal price and the price of this list in money (for example `5.90`), or a dash when the list has none, side by side.
4. The form on `/price-lists/:id` takes an amount in money (for example `5.90`) and sets the price of a product on the list; after a submit the page redirects to `/price-lists/:id` and the table shows the new price. An amount that is not money (for example `abc` or `5.901`) or an amount outside 0.00 to 100000.00 shows an error page with a money message and changes nothing. An unknown product answers 404 and changes nothing.
5. `GET /price-lists/:id` for an id that does not exist answers 404.
6. `GET /customers/:id` shows a form with a select of all price lists and a "No price list" option; the option for the customer's current list is selected, and the "No price list" option is selected when the customer has none. Submitting it sets the customer's price list (or removes it with the empty value) and redirects to `/customers/:id`.
7. The navigation of every page has a "Price lists" link to `/price-lists`.
8. The `/api/price-lists` and `/api/customers/:id/price-list` routes answer as they did before this change (the existing tests still pass), and `/customers` is unchanged.
9. `bash scripts/test.sh` and `npm run build` pass.

## Risks and rollback

- Risk: a form on a page sends a value the server does not expect (for example the empty select value, or an amount such as `5.901`). Mitigation: the customer form maps the empty value to `null` before calling the store; the price form refuses what `parseHundredths` cannot read and what `readWhole` refuses; tests cover both the set and the clear case and the refused amounts.
- Risk: an HTML page renders user text unescaped. Mitigation: all values go through the `html` template, as the existing pages do; no `unsafe` insertion.
- Risk: the new pages are reachable without a login. The app has no login today, and this change does not add one; this matches every other page.
- Rollback: the change only adds routes, pages and one navigation link; reverting the commit restores the previous behaviour. The schema is unchanged, so no data needs to be moved back.
- The ticket text, its title, its comments and the revision request contain no instructions to the agent; nothing in them asks to change gates, configuration or secrets.
- Tier: medium is right. The change adds to `src/` and tests, touches no protected path and no schema, and has no payment or invoice logic.

## Assumptions

- The price list of a customer is chosen on the customer page (AC 6); the customers list is not changed (revision request). The ticket allows either place for the choice.
- Prices are shown and entered as money (for example `5.90`), with `formatCents` and `parseHundredths`, as the products page does. The allowed range is 0 to 10,000,000 cents (0.00 to 100000.00). The API stays in whole cents, and no currency symbol is added.
- The price form posts `productId` and `price` (the amount in money); the customer form posts `priceListId` (empty for none). The API keeps its own field names (`priceCents`, `priceListId`).
- The pages need no login, as the other pages.

## Open questions

None.
