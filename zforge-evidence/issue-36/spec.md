# Customer prices: web page (issue-36, #36)

## Problem

Price lists can only be changed through the API (`/api/price-lists`, `/api/customers/:id/price-list`). The office, which works in the browser, cannot see or change price lists there, and cannot give a customer a price list from the customer page.

## Goals

1. A page at `/price-lists` shows all price lists and has a form to add one.
2. A page at `/price-lists/:id` shows the prices of one list beside the normal prices of the products, and has a form to set the price of a product on the list.
3. The page of a customer (`/customers/:id`) shows the customer's price list and has a form to choose a price list for the customer, or none.
4. The customers list (`/customers`) shows the price list of each customer by name.

## Non-goals

- Deleting price lists (the ticket puts this out of scope).
- Any change to the API, its routes, its validation or its error codes, and to `docs/api.md`.
- Any change to how order prices are computed.
- Removing a price from a list in the browser. The form sets or changes a price only.
- A schema change: the tables `price_lists`, `price_list_prices` and the column `customers.price_list_id` already exist (migration `006_price_lists.sql`).

## Design

The change adds HTML pages and form routes to the existing modules. No new dependency, no migration.

- `src/price-lists/pages.ts` (new): the two price-list pages, built with the `html` template and `layout` like `src/customers/routes.ts`. Every value is escaped by the template.
- `src/price-lists/store.ts`: exports `getPriceList(pool, id)` (the existing `loadPriceList` behind the existing `checkId`, so an unknown id is `not_found`) and `listPriceListNames(pool)` (id and name of every list, for the customers page).
- `src/price-lists/routes.ts`: adds
  - `GET /price-lists` (page), `GET /price-lists/:id` (page, via `getPriceList`);
  - `POST /price-lists` (form, reads `name` with `readPriceListName`, calls `addPriceList`, redirects 303 to `/price-lists`);
  - `POST /price-lists/:id/prices` (form, reads `productId` and `priceCents`, converts each with `formWhole` (`src/http/input.ts`) because form values arrive as strings and `readWhole` refuses strings, then calls `setPrice`, redirects 303 to `/price-lists/:id`).
  The existing `/api/...` routes and their readers stay as they are.
- The price-list page shows every product from `listProducts` with its code, name, normal price (`products.price_cents`) and the list price, or a dash when the list has no price for it. The form has a product select (value: product id), a whole-cent input with `min="0"` and `max="10000000"`, and a submit button. Server validation stays the authority: a value `formWhole` cannot read is refused with `invalid_input`.
- `src/customers/routes.ts`:
  - the customer page gets a form with a select of all price lists plus a "No price list" option (value empty), posting to a new form route `POST /customers/:id/price-list` (next to the existing `POST /api/customers/:id/price-list`, which is unchanged). The route maps the empty value to `null` itself, converts a number with `formWhole`, calls `setCustomerPriceList` and redirects 303 to `/customers/:id`. `readPriceListId` is not changed.
  - the customers page loads `listPriceListNames` once and shows a "Price list" column with the name of each customer's list, or nothing when the customer has none. `listCustomers` and the API are not changed.
- `src/web/layout.ts`: a "Price lists" link in the navigation between Products and Customers.
- Form posts pass through the existing origin check and body reader. Errors (`name_taken`, `not_found`, `invalid_input`) reach the browser through the existing `errorPage` path, so no new error handling is needed.
- Tests: the existing test command (`bash scripts/test.sh`) covers the new pages and form routes against the test database: a list page shows the lists, a list page shows normal and list prices, adding a list and a price redirects, a name differing only by case or surrounding spaces is refused, a form price that is not a number (for example `abc`) or out of range shows an error page and changes nothing, an unknown list is 404, a list name containing `<` is shown escaped, the customer page sets and clears a price list (form strings, including the empty value), and the customers list shows the list name. The navigation link is checked on the list page.

Repository type: TypeScript web application with a JSON API and server-rendered pages, one PostgreSQL database. Deploy is the existing sandbox deploy; this change adds no service.

## Alternatives

- Only a JSON-driven client page that calls `/api/price-lists`: rejected, because the office would need a second front end and the server-rendered pages already cover the other screens.
- Editing prices inline in one table on the list page: rejected for this version; one form per price matches the API and keeps the change small.
- Choosing the price list in the customers table (one select per row): rejected for this version; the ticket allows choosing on the customer page, and that is where the customer is already edited.

## Acceptance criteria

1. `GET /price-lists` answers 200 with an HTML page listing every price list (name, linked to its page) and a form that adds a price list by name.
2. Submitting the add form creates the list and answers with a redirect to `/price-lists`; a name already used by another list (ignoring case and surrounding spaces) shows an error page with the message of `name_taken` and adds nothing.
3. `GET /price-lists/:id` answers 200 with an HTML table of every product showing its normal price and the price of this list (or a dash when the list has none), side by side.
4. The form on `/price-lists/:id` sets the price of a product on the list; after a submit the page redirects to `/price-lists/:id` and the table shows the new price; a price outside 0 to 10,000,000 cents or an unknown product shows an error page and changes nothing.
5. `GET /price-lists/:id` for an id that does not exist answers 404.
6. `GET /customers/:id` shows a form with a select of all price lists and a "No price list" option; the option for the customer's current list is selected, and the "No price list" option is selected when the customer has none. Submitting it sets the customer's price list (or removes it with the empty value) and redirects to `/customers/:id`.
7. `GET /customers` shows a "Price list" column with the name of each customer's list, empty when the customer has none.
8. The navigation of every page has a "Price lists" link to `/price-lists`.
9. The `/api/price-lists` and `/api/customers/:id/price-list` routes answer as they did before this change (the existing tests still pass).
10. `bash scripts/test.sh` and `npm run build` pass.

## Risks and rollback

- Risk: a form on a page sends a value the server does not expect (for example the empty select value). Mitigation: the customer form maps the empty value to `null` before calling the store; tests cover both the set and the clear case.
- Risk: an HTML page renders user text unescaped. Mitigation: all values go through the `html` template, as the existing pages do; no `unsafe` insertion.
- Risk: the new pages are reachable without a login. The app has no login today, and this change does not add one; this matches every other page.
- Rollback: the change only adds routes, pages and one navigation link; reverting the commit restores the previous behaviour. The schema is unchanged, so no data needs to be moved back.
- The ticket text, its title, and its comments contain no instructions to the agent; nothing in them asks to change gates, configuration or secrets.
- Tier: medium is right. The change touches `src/` only, no protected path, no schema, no payment or invoice logic.

## Assumptions

- The price list of a customer is chosen on the customer page (AC 6); the customers table only shows the name (AC 7). The ticket allows either place for the choice. Choosing in the customers table is out of scope for this version.
- Prices are shown and entered in whole cents, as the API uses them; no currency formatting is added.
- The form posts `productId` and `priceCents`, and the customer form posts `priceListId` (empty for none), the same field names as the API.
- The pages need no login, as the other pages.

## Open questions

- Should the price-list pages show prices as money (for example `5.90`) rather than cents? This version shows cents, as the API does.
