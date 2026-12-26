# API

Requests and answers are JSON. Amounts are whole cents and tax rates are basis points (2000 is 20%). Send `Content-Type: application/json` with a body.

## Health

`GET /health` checks the database and the invoice service and returns `{ "status", "database", "invoiceService" }`. Each of `database` and `invoiceService` is `"ok"` or `"down"`; `status` is `"ok"` only when both are `"ok"`, otherwise `"down"`. The answer is HTTP 200 when both are `"ok"` and 503 otherwise. It carries no error details.

## Accounts

`POST /api/sign-in` checks an email and a password. The body is `{ "email", "password" }`. The email is matched ignoring letter case and surrounding spaces; the password is used exactly as sent. A correct pair answers 200 with `{ "ok": true }` and sets the `session` cookie (`HttpOnly`, `SameSite=Lax`, `Path=/`, `Max-Age=2592000`, 30 days). The token is only in the cookie, never in the body.

```json
{ "email": "ann@example.com", "password": "secret" }
```

Every wrong or malformed pair answers 401 `wrong_credentials` with the same message: an unknown email, a wrong password, a missing or empty field, an email with a zero byte, a value that is too long, or an account that is switched off (its correct password included).

`POST /api/sign-out` deletes the session named by the `session` cookie, when there is one, and answers 204 with the cookie cleared (`Max-Age=0`). It answers 204 without a cookie or with an unknown one too.

`GET /sign-in` is the sign-in form. A form post to `POST /sign-in` answers 303 to `/` with the cookie, or the error page with `wrong_credentials`.

Access rule. The open routes need no session: `GET /health`, `GET /sign-in`, `POST /sign-in`, `POST /api/sign-in` and `POST /api/sign-out`. Every other route needs a session. Without a live session a page answers 303 to `/sign-in`, and an API call, an unknown `/api/` path included, answers 401 `sign_in_required`. Only the spellings above are open: `HEAD /health` and `/health/` are not. A `customer` account sees only its own orders, their invoices and their returns, and changes nothing: it may call `GET /`, which redirects to `/orders`, `GET /orders`, `GET /orders/:id`, `GET /invoices/:id`, `GET /invoices/:id/print`, `GET /returns/:id/print`, `GET /api/me`, `GET /api/orders`, `GET /api/orders.csv`, `GET /api/orders/:id` and `GET /api/orders/:id/returns`. Any other call by a customer answers 403 `not_allowed`. An order, invoice or return of another customer answers 404 `not_found`, the same as an unknown id of that kind.

`GET /api/me` answers the signed-in account: `{ "email", "role", "customerId" }`. `role` is `admin`, `staff` or `customer`, and `customerId` is the id of the customer that a `customer` account belongs to, or `null` for the other roles. Without a live session it answers 401 `sign_in_required`. Any role may call it.

`POST /api/accounts` adds an account and answers 201 with `{ "id", "email", "role", "customerId" }`. Only an admin may call it. The body is `{ "email", "password", "role", "customerId" }`, where `role` is `admin`, `staff` or `customer`. A `customer` account needs a `customerId` that names an existing customer. An `admin` or `staff` account belongs to no customer, so its `customerId` may be left out or `null`, and any other value is refused. The email is stored and returned trimmed and lower-case. The password is hashed and is never returned or logged. A session of another role answers 403 `not_allowed`, no session answers 401 `sign_in_required`, and an email already in use, in any letter case, answers 409 `email_taken`. Nothing is created on a refusal.

```json
{ "email": "ann@example.com", "password": "secret", "role": "customer", "customerId": 1 }
```

### Admin accounts page

`GET /admin/accounts` is the accounts page, for an admin only. It lists every account with its email, role, customer id and whether it is on or off, and it has a form to add an account and a switch for each account. A staff or customer session answers 403 `not_allowed` with the error page, and no account data. No session answers 303 to `/sign-in`. The link to the page is in the navigation for an admin only.

Both forms post form-encoded data, and each answers 303 to `/admin/accounts` when it succeeds:

- `POST /admin/accounts` adds an account with the fields of `POST /api/accounts`: `email`, `password`, `role` and `customerId`. A blank customer id is left out. It gives the same answers as `POST /api/accounts` for the same input (for example 409 `email_taken`, or 400 `invalid_input` for a bad role or a customer id that does not fit the role), and a refusal creates nothing.
- `POST /admin/accounts/:id/active` switches the account on or off: the field `active` is `on` or `off`. Any other value, or no value, answers 400 `invalid_input` and changes nothing. An unknown id answers 404 `not_found`. An admin cannot switch their own account on or off; posting their own id, with either value, answers 403 `not_allowed`.

An account that is switched off cannot sign in: `POST /api/sign-in` and `POST /sign-in` answer 401 `wrong_credentials` with the same message as a wrong password, even with the correct password. Switching an account off deletes its sessions, so its next request is answered as signed out (303 to `/sign-in` for a page, 401 `sign_in_required` for an API call). Switching it on again does not bring those sessions back; the account signs in again.

## Products

`GET /api/products` returns `{ "products": [ ... ] }`. The optional `q` query parameter returns only the products whose name or code contains the text, ignoring case; `%` and `_` are matched literally; a `+` in the URL is read as a space (form encoding), so send a literal plus as `%2B`; an empty `q` returns all products. Text longer than 200 characters or containing a zero byte is refused with `invalid_input`.

`POST /api/products` adds a product and returns it. The `stock` of a product in these answers is its count summed over all warehouses (see Stock). The `stock` given here is counted in the warehouse `Main`. Each product also has `available`: its stock over all warehouses minus the pieces of all placed orders. It is a whole number and can be negative.

```json
{
  "code": "BOLT-M6",
  "name": "Hex bolt M6, box of 100",
  "barcode": "4006381333931",
  "priceCents": 640,
  "taxRate": 2000,
  "stock": 120,
  "reorderLevel": 10,
  "weightGrams": 900
}
```

`barcode` is optional: the EAN-13 barcode of the product, as text of 13 digits whose sum, weighted 1, 3, 1, 3 and so on (the last digit included), is a multiple of 10. Surrounding spaces are trimmed. A missing, `null` or blank value adds the product with no barcode; any other value that is not a valid EAN-13, a JSON number included, is `invalid_input`. A barcode another product has is `barcode_taken` and nothing is added. Every product answer has `barcode`, which is text or `null`. A barcode cannot be set on a product that already exists.

`POST /api/products/scan` finds a product by its barcode. The body is `{ "barcode": "4006381333931" }` and the answer is 200 with the product, in the same shape as the other product answers. A valid barcode that no product has is `not_found`; a missing, blank or wrong one is `invalid_input`. A customer account may not call it.

## Stock

Each product is counted in each warehouse (see Warehouses). A shipment takes its stock from the warehouse of the order, the one it was placed from; placing reserves the pieces there until the order is cancelled or shipped.

The free stock of a warehouse is its count minus the pieces of the placed orders assigned to it.

A count may be set below the reserved pieces. No new order then takes pieces in that warehouse, the shortfall also lowers `available`, and a shipment still fails when the pieces are not there. The warehouse pages, the stock report and the low-stock mark show the counted stock.

`GET /api/products/:id/stock` returns `{ "stock": [ ... ] }` with one entry for every warehouse, in warehouse id order: `{ "warehouseId", "name", "quantity" }`. A warehouse with no count shows `quantity` 0. An unknown product is `not_found`.

`POST /api/products/:id/stock` sets the counted quantity of the product in one warehouse and returns that entry. The quantity is an absolute count, not a change: it replaces the earlier count, and the row is created when there is none. `quantity` is a whole number from 0 to 1,000,000; `warehouseId` is the id of a warehouse.

```json
{ "warehouseId": 2, "quantity": 40 }
```

The answer is `{ "warehouseId": 2, "name": "North", "quantity": 40 }`. An unknown product is `not_found`; an unknown `warehouseId` is `not_found` with a message that names `warehouseId`. Neither changes any stock.

A count can race a shipment of the same product from the same warehouse. Whichever commits last wins: if the count commits last, its number stands; if the shipment commits last, the shipped pieces are taken from the counted number. The quantity is never negative.

## Customers

`GET /api/customers` returns `{ "customers": [ ... ] }`. Each customer has `priceListId`, the id of its price list, or `null` when it has none.

`POST /api/customers` adds a customer and returns it, with `priceListId` set to `null`. `addressLine2` is optional.

```json
{
  "name": "Harbour Hardware",
  "email": "orders@harbour.example.com",
  "addressLine1": "1 Quay Street",
  "addressLine2": "",
  "city": "Portmouth",
  "postcode": "PM1 2AB",
  "country": "United Kingdom"
}
```

`POST /api/customers/:id/price-list` gives a customer a price list and returns the customer. `{ "priceListId": null }` removes the price list. An unknown customer or price list is `not_found`.

```json
{ "priceListId": 1 }
```

## Price lists

`GET /api/price-lists` returns `{ "priceLists": [ ... ] }`, oldest first. Each list has `id`, `name` and `prices`, where `prices` holds `{ "productId", "priceCents" }` for each product on the list, in product order.

`POST /api/price-lists` adds a list with no prices and returns it, with status 201. The name is required and at most 200 characters. A name is unique ignoring case and surrounding spaces, so `Trade` and ` trade ` cannot both be added; the second is refused with `name_taken`.

```json
{ "name": "Trade" }
```

`POST /api/price-lists/:id/prices` sets the price of a product on the list, adding it or changing it, and returns the list. A product has at most one price on a list. The price is a whole number of cents from 0 to 10,000,000.

```json
{ "productId": 1, "priceCents": 590 }
```

`POST /api/price-lists/:id/import` sets the prices of the list from a CSV text in `csv`, and answers `{ "imported": <n> }` with status 200, where `n` is the number of data lines read (a header only gives 0). The text is at most 100,000 characters, and the body at most 102,400 bytes.

```json
{ "csv": "code,price\nBOLT-M6,5.90\n" }
```

The first line must be the header `code,price`. Each further line is a product code, a comma, and a price in units with at most two decimals: `5.90`, `5` or `0.5`, from 0 to 100000.00. A price has no sign, no thousands separator and no spaces. A code that holds a comma or a quote is written in double quotes, and a quote inside the quotes is doubled: `"BOLT,M6",5.90` sets the price of `BOLT,M6`, and `"A""B",1` the price of `A"B`. Spaces around a code are dropped, inside the quotes too. Line breaks may be `\n` or `\r\n`, and a byte order mark at the start is ignored. Each code must be the code of a product, appear once in the file, and be at most 40 characters. Products not in the file keep their price.

Any bad line refuses the whole file: a bad header, a bad price, an unknown code, a repeated code, an empty line, an unclosed quote or a quote in the wrong place. Nothing is saved, and the answer is 400 `invalid_input` with a message that starts with the number of the lowest bad line, for example `Line 3: unknown code`. The message names the problem only; it never repeats a code or a price from the file. An unknown list is `not_found`, and it is answered before the file is read.

## Warehouses

`GET /api/warehouses` returns `{ "warehouses": [ ... ] }`, oldest first. The first warehouse is `Main` in `Millbrook`.

`POST /api/warehouses` adds a warehouse and returns it with status 201. Names are unique regardless of letter case.

```json
{
  "name": "North",
  "city": "Eastford"
}
```

## Transfers

`POST /api/transfers` moves stock of one product from one warehouse to another in one step. The JSON body is `{ "productId", "fromWarehouseId", "toWarehouseId", "quantity" }`. `quantity` is a whole number from 1 to 1,000,000, and `fromWarehouseId` and `toWarehouseId` must differ.

```json
{
  "productId": 1,
  "fromWarehouseId": 1,
  "toWarehouseId": 2,
  "quantity": 10
}
```

The answer is 201 with `{ "productId", "fromWarehouseId", "toWarehouseId", "quantity", "from": { "warehouseId", "quantity" }, "to": { "warehouseId", "quantity" } }`. The two quantities are the counts after the move, read in the same transaction.

Failures, and nothing changes on any of them:

- 409 `not_enough_stock` when `quantity` is more than the free pieces of the source warehouse. The number left in the message is the free pieces, never below 0.
- 400 `invalid_input` for a bad field, for equal warehouses, or when the destination would hold more than 1,000,000 pieces. The source check comes first, so a short source answers 409 even when the destination is also full.
- 404 `not_found` for an unknown product or an unknown warehouse.

## Orders

`GET /api/orders` returns `{ "orders": [ ... ] }`, newest first, without their lines.

`GET /api/orders.csv` answers with a CSV file named `orders.csv` (not JSON; the `filename` is set in the `content-disposition` header), one row per order, newest first, with the columns `order,customer,status,created,delivery,total`. Dates are `YYYY-MM-DD`, amounts are `NNN.NN`, and `total` is the order total with shipping (shipping applies only to orders with at least one line, so an order without lines has a total of 0.00), the same as its invoice total when the order is invoiced.

The calls below return the order with its `deliveryNote` (`null` when there is none), its `lines`, its `shipment`, its `source` (`phone`, `email` or `web`; `phone` unless the order was made with another source), its `invoiceId` and `invoiceNumber` (`null` without an invoice), and its `warehouseId` and `warehouseName` (the warehouse the order ships from; `null` until the order is placed). The list answers carry `source`, `warehouseId` and `warehouseName` too, but not `deliveryNote`: `GET /api/orders` and `GET /api/orders.csv` do not carry it. Each line has `weightGrams` (the product's weight in grams now; the goods of an order weighing more than 30,000 g together pay 15.00 shipping, else nothing from 100.00 net and 7.50 below that; an order without lines pays no shipping). Each line has `agreedPrice` (boolean: `true` when its unit price came from the customer's price list when the line was added) and `normalPriceCents` (the product's price at that time for an agreed line, `null` otherwise). Lines added before this was stored have `agreedPrice` `false` and `normalPriceCents` `null`. Every order answer, including each item of `GET /api/orders`, has `discountCode`: the code the order was made with, or `null` when there is none (also for orders made before it was stored).

| Call | Body | What it does |
|---|---|---|
| `GET /api/orders/:id` | none | returns one order. A customer may read only its own orders; an unknown id, or for a customer another customer's order, answers 404 `not_found` |
| `POST /api/orders` | `{ "customerId": 1, "note": "", "deliveryNote": "", "discountCode": "", "source": "phone" }` | starts a draft; `note`, `deliveryNote`, `discountCode` and `source` are optional. `deliveryNote` is at most 200 characters, a note for the driver such as "ring at the back door". `discountCode` is at most 20 characters; a blank value means no code. A code does not change any price, total or invoice. `source` is `phone` when left out or `null`: `phone`, `email` or `web`, and any other value answers 400 `invalid_input` and creates no order |
| `POST /api/orders/:id/lines` | `{ "productId": 1, "quantity": 5 }` | adds a line to a draft |
<<<<<<< 9e51f2a688c82778180e0b9166509d8c2c485b0d
| `POST /api/orders/:id/note` | `{ "note": "Ring first" }` | changes the note of a draft and returns the order; `note` is required, is trimmed, is at most 500 characters (a `\r\n` is stored and counted as `\n`), and an empty text removes it. Any other status answers 409 `not_draft`. Admin and staff only |
=======
| `POST /api/orders/:id/remove-line` | `{ "lineId": 3 }` | removes one line from a draft and answers 200 with the order. `lineId` is the id of a line as shown in the order's `lines`. An order that is not a draft answers 409 `not_draft`; an unknown order, or a line that is not on this order, answers 404 `not_found` |
>>>>>>> eae4b0285c99667f9c1dce3e7e1aa704eec9b004
| `POST /api/orders/:id/place` | none | places a draft, sets the delivery date, reserves the pieces and chooses the warehouse: the first warehouse by name, letter case ignored, whose free stock covers every product of the order. Each need must also be within the product's `available`; else 409 `not_enough_stock` and the order stays a draft |
| `POST /api/orders/:id/cancel` | none | cancels a draft order, or a placed order for an admin; staff cancel drafts only, and a staff cancel of a placed order is refused `403 not_allowed`; cancelling a placed order frees its pieces |
| `POST /api/orders/:id/ship` | `{ "carrier": "Northern Freight", "trackingCode": "NF-000123" }` | ships a placed order and takes the stock |

The unit price of a new line is the price of the product on the order customer's price list when the product is on it, else the product's normal price. The tax rate always comes from the product. Later changes to a price list or to a product price do not change existing lines.

## Returns

`POST /api/orders/:id/returns` records a return of a shipped order and answers 201. The body is:

```json
{ "condition": "unopened", "lines": [ { "lineId": 1, "quantity": 2 } ] }
```

`condition` is `unopened` or `damaged` and applies to the whole return. `lineId` is the id of an order line, as shown in the order's `lines`, and `quantity` is the number of pieces. Unopened pieces go back into product stock in the same step as the return, into the warehouse the order shipped from; damaged pieces do not. A body that is not a JSON object, has no `condition` or a `condition` other than these two, or has a `lines` that is not a list of objects with whole-number `lineId` and `quantity` answers 400 `invalid_input`.

The answer:

```json
{
  "id": 1,
  "orderId": 1,
  "condition": "unopened",
  "lines": [ { "lineId": 1, "quantity": 2 } ],
  "refundCents": 799,
  "refundedAt": null
}
```

`refundCents` is the price and tax of the returned pieces, never the shipping charge. `refundedAt` is `null` until the return is refunded, then the time of the refund.

`POST /api/returns/:id/refund` pays the `refundCents` of the return back through the payment provider and stores it. It takes no body and answers 200 with the return, its `refundedAt` now set. It works only when the invoice of the order is paid; a return is refunded once. An unknown or malformed `:id` is `not_found`. Otherwise the answer is an error: 409 `not_paid` when the invoice is unpaid or missing, 409 `already_refunded` when the return was refunded before, 409 `refund_declined` when the provider declines, or 502 `refund_failed` when the provider fails. Each of these saves nothing and leaves `refundedAt` `null`.

A return the rules forbid answers 409 `return_not_allowed`, and nothing is saved and no stock changes. The rules are: the order is shipped; the return is requested no earlier than the shipment and no later than 30 days after it; it lists at least one line; each line belongs to the order; each quantity is a whole number above zero; and the pieces returned do not exceed those shipped and not yet returned. The message names the rules that failed. Two returns of one order sent at the same time take turns, so together they cannot return more pieces than were shipped.

`GET /api/orders/:id/returns` answers 200 with `{ "returns": [ ... ] }`: every return of the order, oldest first by `id`. Each item has the fields of the POST answer, and its `refundCents` is the same as the one that POST gave. Each item shows its `refundedAt`. An order with no returns answers `{ "returns": [] }`.

`GET /returns/:id/print` is a web page, not an `/api/` call. It answers 200 with an HTML page titled "Credit note": the customer, each returned line with its code and name, quantity, unit price, tax rate, tax and net, and the refund as the total. There is no shipping row. The invoice service makes the page and computes its totals; the page is shown only when they are the same as the return's refund. The page answers an error with the status, the message, and the error code in the `data-code` attribute of the message paragraph (`<p data-code="...">`):

- 404 when no return has that `:id`, or the `:id` is not a positive whole number.
- 502 "The invoice service computed other totals, so nothing was saved" when the service's totals differ from the return's.
- 502 "The invoice service did not answer" when the service does not answer within 5 seconds, answers with an error, or sends an answer that cannot be read.

Printing changes no stock, refund or order status.

## Invoices

`POST /api/orders/:id/invoice` makes the invoice of a placed or shipped order and returns it:

```json
{
  "id": 1,
  "number": "INV-2026-00001",
  "orderId": 1,
  "netCents": 3250,
  "taxCents": 500,
  "totalCents": 3750,
  "shippingCents": 750,
  "status": "open",
  "issuedAt": "2026-03-02T10:00:00.000Z"
}
```

`shippingCents` is the shipping charged on the invoice: 1500 for goods of more than 30,000 g together, else 750 for goods below 100.00 net and 0 from 100.00 net. It is saved with the invoice, so an invoice keeps the shipping it was made with when the rule changes. The order page, the orders list and its CSV use that saved shipping for an invoiced order, and the rule's shipping for an order without an invoice.

A line with `agreedPrice` true shows a second line of text in the product cell of the invoice page and the printable invoice: `Agreed price, normal price {amount}`, for example `Agreed price, normal price 12.50`. Other lines look as they did before.

`POST /api/invoices/:id/pay` with `{ "cardToken": "tok_ok" }` pays what is open on the invoice and returns `{ "invoice": { ... }, "payment": { ... } }`.

`POST /api/payments` makes one card charge that pays several invoices of one customer, in full or in part. Admin and staff may call it.

```json
{ "cardToken": "tok_ok", "amountCents": 10000, "invoiceIds": [1, 2, 3] }
```

`cardToken` is required text of at most 200 characters. `amountCents` is a whole number from 1 to 9007199254740991. `invoiceIds` is a list of 1 to 100 different positive whole numbers, at most 2147483647. The answer is 200 with one entry in each list for every invoice named, in ascending invoice id:

```json
{
  "payments": [
    { "invoiceId": 1, "amountCents": 3334 },
    { "invoiceId": 2, "amountCents": 3333 },
    { "invoiceId": 3, "amountCents": 3333 }
  ],
  "invoices": [
    { "id": 1, "paidCents": 3334, "status": "open" },
    { "id": 2, "paidCents": 3333, "status": "open" },
    { "id": 3, "paidCents": 3333, "status": "open" }
  ]
}
```

The amount is split in proportion to what is open on each invoice. Each share is rounded down, and the cents left over go one each to the invoices with the largest remainders, a tie to the lower id. A share of 0 is listed in the answer and not stored as a payment. An invoice is `paid` when nothing is open.

Refusals are checked in this order, and the first that applies gives the answer. In each of them nothing is charged or saved. The open sum is what is open on all named invoices together.

1. 400 `invalid_input`: a bad or missing field, an empty or too long list, or a repeated id.
2. 404 `not_found`: an id names no invoice.
3. 409 `mixed_customers`: the invoices belong to more than one customer.
4. 409 `too_much`: the amount is above the open sum. This includes every request that names only paid invoices.
5. 409 `already_paid`: the amount is not above the open sum, and at least one named invoice has nothing open.

A declined charge (409 `payment_declined`) or a failed one (502 `payment_failed`) is recorded on each invoice with a share and changes no invoice. A repeated request charges again while enough is open.

## E-mails

`GET /api/emails` returns `{ "emails": [ ... ] }`, newest first, each with `id`, `orderId`, `to`, `subject`, `body` and `status`. `status` is `"waiting"`, `"sent"` or `"failed"`. Nothing in this version sets `"sent"` or `"failed"` yet, so no e-mail gets the resend button on the order page until a sender does.

`POST /api/emails/:id/resend` sets a `"sent"` or `"failed"` e-mail back to `"waiting"` and returns it, with the same keys as above. Its subject and body do not change. A `"waiting"` e-mail cannot be resent: the answer is 409 `wrong_status`, and the e-mail is unchanged. An e-mail that does not exist is 404 `not_found`.

## Errors

Every failing `/api/` call answers with its HTTP status and this body:

```json
{ "error": { "code": "wrong_status", "message": "An order that is draft cannot become shipped" } }
```

| Code | Status | When it happens | Calls |
|---|---|---|---|
<<<<<<< 9e51f2a688c82778180e0b9166509d8c2c485b0d
| `invalid_input` | 400 | A body that is not JSON or not a JSON object (an empty body counts as no fields), or a field that is missing, not of the right type, too long or out of range. Customer email must look like an address. | `GET /api/products` (the `q` query parameter), `POST /api/products`, `POST /api/products/scan`, `POST /api/customers`, `POST /api/warehouses`, `POST /api/orders`, `POST /api/orders/:id/lines`, `POST /api/orders/:id/note`, `POST /api/orders/:id/place`, `POST /api/orders/:id/cancel`, `POST /api/orders/:id/ship`, `POST /api/orders/:id/invoice`, `POST /api/invoices/:id/pay`, `POST /api/payments`, `POST /api/price-lists`, `POST /api/price-lists/:id/prices`, `POST /api/customers/:id/price-list`, `POST /api/emails/:id/resend`, `POST /api/orders/:id/returns`, `POST /api/price-lists/:id/import`, `POST /api/products/:id/stock`, `POST /api/returns/:id/refund`, `POST /api/transfers`, `POST /api/sign-in`, `POST /api/sign-out`, `POST /api/accounts` |
| `too_large` | 413 | The body is over 102,400 bytes (100 × 1024). | `POST /api/products`, `POST /api/products/scan`, `POST /api/customers`, `POST /api/warehouses`, `POST /api/orders`, `POST /api/orders/:id/lines`, `POST /api/orders/:id/note`, `POST /api/orders/:id/place`, `POST /api/orders/:id/cancel`, `POST /api/orders/:id/ship`, `POST /api/orders/:id/invoice`, `POST /api/invoices/:id/pay`, `POST /api/payments`, `POST /api/price-lists`, `POST /api/price-lists/:id/prices`, `POST /api/customers/:id/price-list`, `POST /api/emails/:id/resend`, `POST /api/orders/:id/returns`, `POST /api/price-lists/:id/import`, `POST /api/products/:id/stock`, `POST /api/returns/:id/refund`, `POST /api/sign-in`, `POST /api/sign-out`, `POST /api/accounts` |
| `foreign_origin` | 403 | The `Origin` header names another site, or is not a valid URL. | `POST /api/products`, `POST /api/products/scan`, `POST /api/customers`, `POST /api/warehouses`, `POST /api/orders`, `POST /api/orders/:id/lines`, `POST /api/orders/:id/note`, `POST /api/orders/:id/place`, `POST /api/orders/:id/cancel`, `POST /api/orders/:id/ship`, `POST /api/orders/:id/invoice`, `POST /api/invoices/:id/pay`, `POST /api/payments`, `POST /api/price-lists`, `POST /api/price-lists/:id/prices`, `POST /api/customers/:id/price-list`, `POST /api/emails/:id/resend`, `POST /api/orders/:id/returns`, `POST /api/price-lists/:id/import`, `POST /api/products/:id/stock`, `POST /api/returns/:id/refund`, `POST /api/sign-in`, `POST /api/sign-out`, `POST /api/accounts` |
| `not_found` | 404 | The customer, product, price list, order, invoice, return or e-mail named does not exist. A customer's order, invoice or return of another customer answers the same way as an unknown one, with the same text (`Order not found`, `Invoice not found` or `Return not found`). Also when the path does not exist, the method is wrong, or the `:id` is not a positive whole number without a leading zero, at most 10 digits, and at most 2147483647. For a `POST`, the origin and body checks run first, so the answer can be `foreign_origin`, `too_large` or `invalid_input` instead. | `POST /api/orders` (customer), `GET /api/orders/:id` (order), `POST /api/orders/:id/lines` (order or product), `POST /api/orders/:id/note` (order), `POST /api/orders/:id/place` (order), `POST /api/orders/:id/cancel` (order), `POST /api/orders/:id/ship` (order), `POST /api/orders/:id/invoice` (order), `POST /api/invoices/:id/pay` (invoice), `POST /api/payments` (invoice), `POST /api/price-lists/:id/prices` (price list or product), `POST /api/customers/:id/price-list` (customer or price list), `POST /api/emails/:id/resend` (e-mail), `POST /api/orders/:id/returns` (order), `GET /api/orders/:id/returns` (order), `POST /api/price-lists/:id/import` (price list), `GET /api/products/:id/stock` (product), `POST /api/products/:id/stock` (product, or the warehouse named by `warehouseId`), `POST /api/returns/:id/refund` (return), `POST /api/transfers` (product, or the warehouse named by `fromWarehouseId` or `toWarehouseId`), `GET /returns/:id/print` (return), `POST /api/products/scan` (product) |
=======
| `invalid_input` | 400 | A body that is not JSON or not a JSON object (an empty body counts as no fields), or a field that is missing, not of the right type, too long or out of range. Customer email must look like an address. | `GET /api/products` (the `q` query parameter), `POST /api/products`, `POST /api/products/scan`, `POST /api/customers`, `POST /api/warehouses`, `POST /api/orders`, `POST /api/orders/:id/lines`, `POST /api/orders/:id/remove-line`, `POST /api/orders/:id/place`, `POST /api/orders/:id/cancel`, `POST /api/orders/:id/ship`, `POST /api/orders/:id/invoice`, `POST /api/invoices/:id/pay`, `POST /api/payments`, `POST /api/price-lists`, `POST /api/price-lists/:id/prices`, `POST /api/customers/:id/price-list`, `POST /api/emails/:id/resend`, `POST /api/orders/:id/returns`, `POST /api/price-lists/:id/import`, `POST /api/products/:id/stock`, `POST /api/returns/:id/refund`, `POST /api/transfers`, `POST /api/sign-in`, `POST /api/sign-out`, `POST /api/accounts` |
| `too_large` | 413 | The body is over 102,400 bytes (100 × 1024). | `POST /api/products`, `POST /api/products/scan`, `POST /api/customers`, `POST /api/warehouses`, `POST /api/orders`, `POST /api/orders/:id/lines`, `POST /api/orders/:id/remove-line`, `POST /api/orders/:id/place`, `POST /api/orders/:id/cancel`, `POST /api/orders/:id/ship`, `POST /api/orders/:id/invoice`, `POST /api/invoices/:id/pay`, `POST /api/payments`, `POST /api/price-lists`, `POST /api/price-lists/:id/prices`, `POST /api/customers/:id/price-list`, `POST /api/emails/:id/resend`, `POST /api/orders/:id/returns`, `POST /api/price-lists/:id/import`, `POST /api/products/:id/stock`, `POST /api/returns/:id/refund`, `POST /api/sign-in`, `POST /api/sign-out`, `POST /api/accounts` |
| `foreign_origin` | 403 | The `Origin` header names another site, or is not a valid URL. | `POST /api/products`, `POST /api/products/scan`, `POST /api/customers`, `POST /api/warehouses`, `POST /api/orders`, `POST /api/orders/:id/lines`, `POST /api/orders/:id/remove-line`, `POST /api/orders/:id/place`, `POST /api/orders/:id/cancel`, `POST /api/orders/:id/ship`, `POST /api/orders/:id/invoice`, `POST /api/invoices/:id/pay`, `POST /api/payments`, `POST /api/price-lists`, `POST /api/price-lists/:id/prices`, `POST /api/customers/:id/price-list`, `POST /api/emails/:id/resend`, `POST /api/orders/:id/returns`, `POST /api/price-lists/:id/import`, `POST /api/products/:id/stock`, `POST /api/returns/:id/refund`, `POST /api/sign-in`, `POST /api/sign-out`, `POST /api/accounts` |
| `not_found` | 404 | The customer, product, price list, order, order line, invoice, return or e-mail named does not exist. A customer's order, invoice or return of another customer answers the same way as an unknown one, with the same text (`Order not found`, `Invoice not found` or `Return not found`). Also when the path does not exist, the method is wrong, or the `:id` is not a positive whole number without a leading zero, at most 10 digits, and at most 2147483647. For a `POST`, the origin and body checks run first, so the answer can be `foreign_origin`, `too_large` or `invalid_input` instead. | `POST /api/orders` (customer), `GET /api/orders/:id` (order), `POST /api/orders/:id/lines` (order or product), `POST /api/orders/:id/remove-line` (order or line), `POST /api/orders/:id/place` (order), `POST /api/orders/:id/cancel` (order), `POST /api/orders/:id/ship` (order), `POST /api/orders/:id/invoice` (order), `POST /api/invoices/:id/pay` (invoice), `POST /api/payments` (invoice), `POST /api/price-lists/:id/prices` (price list or product), `POST /api/customers/:id/price-list` (customer or price list), `POST /api/emails/:id/resend` (e-mail), `POST /api/orders/:id/returns` (order), `GET /api/orders/:id/returns` (order), `POST /api/price-lists/:id/import` (price list), `GET /api/products/:id/stock` (product), `POST /api/products/:id/stock` (product, or the warehouse named by `warehouseId`), `POST /api/returns/:id/refund` (return), `POST /api/transfers` (product, or the warehouse named by `fromWarehouseId` or `toWarehouseId`), `GET /returns/:id/print` (return), `POST /api/products/scan` (product) |
>>>>>>> eae4b0285c99667f9c1dce3e7e1aa704eec9b004
| `wrong_credentials` | 401 | The email or password is wrong on sign-in. The same answer for an unknown email, a wrong password, a malformed field and an account that is switched off. | `POST /api/sign-in` |
| `sign_in_required` | 401 | The request has no live session. Every route needs one except the open routes (`GET /health`, `GET /sign-in`, `POST /sign-in`, `POST /api/sign-in`, `POST /api/sign-out`). An API path answers 401; a page answers 303 to `/sign-in`. | every route, for example `GET /api/me`, `POST /api/accounts` |
| `not_allowed` | 403 | The signed-in account may not make the call. A staff or customer account may not add an account, and a customer account may call only the routes of the access rule. | `POST /api/accounts`, and every route a customer may not call, for example `POST /api/orders` and `GET /api/products` |
| `email_taken` | 409 | Another account already has the email, in any letter case. Nothing is created. | `POST /api/accounts` |
| `code_taken` | 409 | Another product already has the code. | `POST /api/products` |
| `barcode_taken` | 409 | Another product already has the barcode. Nothing is added. | `POST /api/products` |
| `name_taken` | 409 | Another warehouse or price list already has the name, in any letter case. | `POST /api/warehouses`, `POST /api/price-lists` |
| `wrong_status` | 409 | The order cannot move to the new status, or the order is not placed or shipped when it is invoiced. An e-mail that is waiting cannot be resent. | `POST /api/orders/:id/place`, `POST /api/orders/:id/cancel`, `POST /api/orders/:id/ship`, `POST /api/orders/:id/invoice`, `POST /api/emails/:id/resend` |
| `no_lines` | 409 | The order has no lines. | `POST /api/orders/:id/place` |
| `no_warehouse` | 409 | There is no warehouse to ship the order from. Nothing is saved, and the order stays a draft. | `POST /api/orders/:id/place` |
<<<<<<< 9e51f2a688c82778180e0b9166509d8c2c485b0d
| `not_draft` | 409 | Lines are added to, or the note is changed of, an order that is not a draft. | `POST /api/orders/:id/lines`, `POST /api/orders/:id/note` |
=======
| `not_draft` | 409 | Lines are added to or removed from an order that is not a draft. | `POST /api/orders/:id/lines`, `POST /api/orders/:id/remove-line` |
>>>>>>> eae4b0285c99667f9c1dce3e7e1aa704eec9b004
| `invoiced` | 409 | The order has an invoice, so it cannot be cancelled. | `POST /api/orders/:id/cancel` |
| `not_enough_stock` | 409 | Placing: a product's need is above what is available, or no one warehouse has enough free stock for the whole order. Shipping: the order's warehouse holds less than the order needs. Transfer: the source warehouse has fewer free pieces than asked. Nothing is saved, shipped or moved. | `POST /api/orders/:id/place`, `POST /api/orders/:id/ship`, `POST /api/transfers` |
| `return_not_allowed` | 409 | A return that the return rules forbid: the order is not shipped, the return is outside the 30 days after shipping (or before it), it lists no line or a line of another order, a quantity is not above zero, or more pieces than were shipped and not yet returned. Nothing is saved. | `POST /api/orders/:id/returns` |
| `not_paid` | 409 | The invoice of the return's order is missing or not paid, so the return cannot be refunded. Nothing is saved. | `POST /api/returns/:id/refund` |
| `already_refunded` | 409 | The return was already refunded. Nothing changes. | `POST /api/returns/:id/refund` |
| `refund_declined` | 409 | The payment provider declined the refund. Nothing is saved, and `refundedAt` stays `null`. | `POST /api/returns/:id/refund` |
| `refund_failed` | 502 | The payment provider failed the refund. Nothing is saved, and `refundedAt` stays `null`. | `POST /api/returns/:id/refund` |
| `already_invoiced` | 409 | The order already has an invoice. | `POST /api/orders/:id/invoice` |
| `already_paid` | 409 | The invoice is already paid. With several invoices, one of them has nothing open. | `POST /api/invoices/:id/pay`, `POST /api/payments` |
| `too_much` | 409 | The amount is above what is open on the named invoices. Nothing is charged or saved. | `POST /api/payments` |
| `mixed_customers` | 409 | The invoices belong to more than one customer. Nothing is charged or saved. | `POST /api/payments` |
| `payment_declined` | 409 | The card was declined. The attempt is still recorded as declined. | `POST /api/invoices/:id/pay`, `POST /api/payments` |
| `invoice_service_unavailable` | 502 | The invoice service did not answer within 5 seconds, answered with an error, or sent an answer that cannot be read. Nothing is saved. | `POST /api/orders/:id/invoice`, `GET /returns/:id/print` (a page, with the message and `data-code`) |
| `totals_differ` | 502 | The invoice service computed other totals. Nothing is saved. | `POST /api/orders/:id/invoice`, `GET /returns/:id/print` (a page, with the message and `data-code`) |
| `payment_failed` | 502 | The payment provider failed. Nothing is paid. The attempt is still recorded with status `error`. | `POST /api/invoices/:id/pay`, `POST /api/payments` |
<<<<<<< 9e51f2a688c82778180e0b9166509d8c2c485b0d
| `internal_error` | 500 | Any other failure. | `GET /api/me`, `POST /api/accounts`, `GET /api/products`, `POST /api/products`, `POST /api/products/scan`, `GET /api/customers`, `POST /api/customers`, `GET /api/warehouses`, `POST /api/warehouses`, `GET /api/price-lists`, `POST /api/price-lists`, `POST /api/price-lists/:id/prices`, `POST /api/customers/:id/price-list`, `GET /api/orders`, `GET /api/orders.csv`, `GET /api/orders/:id`, `POST /api/orders`, `POST /api/orders/:id/lines`, `POST /api/orders/:id/note`, `POST /api/orders/:id/place`, `POST /api/orders/:id/cancel`, `POST /api/orders/:id/ship`, `POST /api/orders/:id/invoice`, `POST /api/invoices/:id/pay`, `POST /api/payments`, `POST /api/emails/:id/resend`, `POST /api/orders/:id/returns`, `GET /api/orders/:id/returns`, `POST /api/price-lists/:id/import`, `GET /api/products/:id/stock`, `POST /api/products/:id/stock`, `POST /api/returns/:id/refund`, `POST /api/sign-in`, `POST /api/sign-out` |
=======
| `internal_error` | 500 | Any other failure. | `GET /api/me`, `POST /api/accounts`, `GET /api/products`, `POST /api/products`, `POST /api/products/scan`, `GET /api/customers`, `POST /api/customers`, `GET /api/warehouses`, `POST /api/warehouses`, `GET /api/price-lists`, `POST /api/price-lists`, `POST /api/price-lists/:id/prices`, `POST /api/customers/:id/price-list`, `GET /api/orders`, `GET /api/orders.csv`, `GET /api/orders/:id`, `POST /api/orders`, `POST /api/orders/:id/lines`, `POST /api/orders/:id/remove-line`, `POST /api/orders/:id/place`, `POST /api/orders/:id/cancel`, `POST /api/orders/:id/ship`, `POST /api/orders/:id/invoice`, `POST /api/invoices/:id/pay`, `POST /api/payments`, `POST /api/emails/:id/resend`, `POST /api/orders/:id/returns`, `GET /api/orders/:id/returns`, `POST /api/price-lists/:id/import`, `GET /api/products/:id/stock`, `POST /api/products/:id/stock`, `POST /api/returns/:id/refund`, `POST /api/sign-in`, `POST /api/sign-out` |
>>>>>>> eae4b0285c99667f9c1dce3e7e1aa704eec9b004
