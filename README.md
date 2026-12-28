# Order desk

Orders, invoices and shipping for a small wholesaler. A TypeScript application serves the web pages and a JSON API, keeps its data in Postgres and asks a small Python service to check invoice totals and to print invoices.

Accounts and sign-in exist (`/sign-in`, `POST /api/sign-in`). The open routes are `GET /health`, `GET /sign-in`, `POST /sign-in`, `POST /api/sign-in` and `POST /api/sign-out`; every other route needs a session. A page without a session goes to `/sign-in`, and an API call answers 401 `sign_in_required`. `GET /api/me` tells the signed-in account its role, and an admin adds accounts through `POST /api/accounts`. Admins manage accounts in the browser at `/admin/accounts`: they add accounts and switch them off or on. A `customer` account sees only its own orders, invoices and returns, and changes nothing: its other calls answer 403 `not_allowed`. It runs on an internal network for now.

## What you need

- Node 22
- Python 3.12 or later
- Postgres 16, with a user that may create databases (the tests and the sandbox deploy make their own)

## Run it

```
export DATABASE_URL=postgres://postgres:postgres@127.0.0.1:5432/postgres
export ADMIN_EMAIL=admin@example.com
export ADMIN_PASSWORD=choose-a-long-password
bash scripts/install.sh
npm run build
node scripts/seed.mjs
bash scripts/start.sh
```

Then open http://127.0.0.1:3000 and sign in at `/sign-in` with `ADMIN_EMAIL` and `ADMIN_PASSWORD`. Set both on the first start: with no account, nobody can sign in, and the first account is made only from these two settings when no account exists. The seed adds made-up products, customers and orders, and can be run again. Database migrations run when the application starts.

## Import customers

A list of new customers is imported with one command, after `npm run build` and with `DATABASE_URL` set:

    node scripts/import-customers.mjs <file.csv>

The file is UTF-8 and its first line is `name,email,addressLine1,addressLine2,city,postcode,country`. Each row follows the rules of the customer form. A row whose email a customer or an earlier row already has, without regard to upper and lower case, is skipped, so the same list can be imported again. The command prints each skipped line with the reason, then how many customers it added and skipped. A file that cannot be read as such a list adds nobody and ends with a non-zero exit code.

## Test and deploy

| Command | What it does |
|---|---|
| `bash scripts/test.sh` | type check, TypeScript tests, Python tests |
| `npm run build` | compiles `src/` to `dist/` |
| `bash scripts/start-review.sh` | starts the application like `start.sh` for a try-out, with an admin, a staff and a customer account, and prints a signed-in session of each and their password. Only for an empty local database that is thrown away |
| `node scripts/deploy-sandbox.mjs` | builds, starts both parts with a temporary database, checks their health and removes it all |

## Settings

Set them as environment variables.

| Name | Default | Meaning |
|---|---|---|
| `DATABASE_URL` | none | address of the database; `ZFORGE_DB_URL` is used when it is not set |
| `PORT` | `3000` | port of the application |
| `HOST` | `127.0.0.1` | address the application listens on |
| `INVOICE_PORT` | `3100` | port of the invoice service, which listens on 127.0.0.1 only |
| `ADMIN_EMAIL` | none | email of the first account; set it on the first start, because it creates that account when no account exists, and it is ignored after that |
| `ADMIN_PASSWORD` | none | password of the first account; set it with `ADMIN_EMAIL` on the first start; the application never logs it |

## How it works

- An order is a draft, then placed, then shipped. A draft can be cancelled by staff or an admin, a placed order by an admin only, and an order with an invoice cannot be cancelled. Lines can be added to drafts only. The note of a draft can be changed, on its page or through the API.
- A line takes its price from the customer's price list when the product is on it, else from the product, at the time it is added; the tax rate still comes from the product.
- Delivery is on the second working day after the day the order is placed when it is placed on a working day before 12:00 UTC, else on the third. Working days are Monday to Friday in UTC; public holidays are not considered. A placed order keeps its date.
- A placed order holds the pieces of its lines until it is cancelled or shipped. Stock goes down when an order ships. An order that cannot be filled from one warehouse's free stock cannot be placed.
- The page of a draft warns when the quantity of a product (its lines added up) is more than 10 times the largest quantity of one product on any placed or shipped order of that customer. A customer with no such order gets no warning, and the draft can still be placed.
- The customers page shows the number of customers above its table.
- The customers page shows the number of customers in each country, the largest first. Country texts that differ only in upper and lower case or surrounding spaces count as one country; different names of one country, such as "UK" and "United Kingdom", are counted separately.
- Money is whole cents. Tax is rounded half up on each line, then added. Shipping has no tax: it is 15.00 for goods that weigh more than 30 kg (30,000 g) together, also when they cost 100.00 or more; else goods of 100.00 or more net ship free, and below that it is 7.50. An order without lines costs 0.00. An invoiced order keeps the shipping saved with its invoice.
- A placed or shipped order can be invoiced. Invoice numbers run without gaps within a year, such as `INV-2026-00001`.
- An invoice marks the lines priced from a customer's price list, with the product's normal price on each such line.
- One payment can cover several invoices of one customer and may be less than what is open; it is split in proportion to what is open on each. An invoice is paid when nothing is open. The payment provider is a stand-in: the card token `tok_ok` succeeds, `tok_declined` is declined and `tok_error` fails. A refund of a return always succeeds at the stand-in: it takes no card token.
- Each answered request writes one JSON log line to standard output with pino 10.4.0.
- A payment that is declined, fails at the provider or gets no answer also writes one plain text line to standard output, such as `payment failed invoice=INV-2026-00001 order=12 customer=3 amountCents=12500 status=declined reference=pay_<uuid>`. A payment over several invoices writes one line for each invoice with a share, with that invoice's number, order and share as `amountCents` and the same reference in each. `amountCents` is what was to be paid on that invoice, which can be less than its total. `status` is `declined`, `error` or `no_answer` (then `reference=none`). The line holds no card token, name, email or address.

The API is described in [docs/api.md](docs/api.md).
