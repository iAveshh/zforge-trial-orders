# API

Requests and answers are JSON. Amounts are whole cents and tax rates are basis points (2000 is 20%). Send `Content-Type: application/json` with a body.

## Health

`GET /health` checks the database and the invoice service and returns `{ "status", "database", "invoiceService" }`. Each of `database` and `invoiceService` is `"ok"` or `"down"`; `status` is `"ok"` only when both are `"ok"`, otherwise `"down"`. The answer is HTTP 200 when both are `"ok"` and 503 otherwise. It carries no error details.

## Products

`GET /api/products` returns `{ "products": [ ... ] }`. The optional `q` query parameter returns only the products whose name or code contains the text, ignoring case; `%` and `_` are matched literally; a `+` in the URL is read as a space (form encoding), so send a literal plus as `%2B`; an empty `q` returns all products. Text longer than 200 characters or containing a zero byte is refused with `invalid_input`.

`POST /api/products` adds a product and returns it.

```json
{
  "code": "BOLT-M6",
  "name": "Hex bolt M6, box of 100",
  "priceCents": 640,
  "taxRate": 2000,
  "stock": 120,
  "reorderLevel": 10,
  "weightGrams": 900
}
```

## Customers

`GET /api/customers` returns `{ "customers": [ ... ] }`.

`POST /api/customers` adds a customer and returns it. `addressLine2` is optional.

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

## Orders

`GET /api/orders` returns `{ "orders": [ ... ] }`, newest first, without their lines.

`GET /api/orders.csv` answers with a CSV file named `orders.csv` (not JSON; the `filename` is set in the `content-disposition` header), one row per order, newest first, with the columns `order,customer,status,created,delivery,total`. Dates are `YYYY-MM-DD`, amounts are `NNN.NN`, and `total` is the order total with shipping, the same as its invoice total when the order is invoiced.

The calls below return the order with its `lines`, its `shipment` and its `invoiceId` and `invoiceNumber` (`null` without an invoice).

| Call | Body | What it does |
|---|---|---|
| `POST /api/orders` | `{ "customerId": 1, "note": "" }` | starts a draft; `note` is optional |
| `POST /api/orders/:id/lines` | `{ "productId": 1, "quantity": 5 }` | adds a line to a draft |
| `POST /api/orders/:id/place` | none | places a draft and sets the delivery date |
| `POST /api/orders/:id/cancel` | none | cancels a draft or placed order |
| `POST /api/orders/:id/ship` | `{ "carrier": "Northern Freight", "trackingCode": "NF-000123" }` | ships a placed order and takes the stock |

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
  "status": "open",
  "issuedAt": "2026-03-02T10:00:00.000Z"
}
```

`POST /api/invoices/:id/pay` with `{ "cardToken": "tok_ok" }` pays the invoice and returns `{ "invoice": { ... }, "payment": { ... } }`.
