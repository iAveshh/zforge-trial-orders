# Plan: show the net with shipping, the tax and the total on the order page (issue-2)

Spec: `zforge-evidence/issue-2/spec.md`. Tier: medium.
Commands the plan runs: `bash scripts/test.sh` (tests), `npm run build` (build). `bash scripts/install.sh` only if dependencies are missing.
Local services: the tests read `ZFORGE_DB_HOST`, `ZFORGE_DB_PORT` and `ZFORGE_DB_URL` from the environment. No step starts a service or hard-codes these values.

Each task is test-first: write the failing test, run it and expect FAIL, implement, run again and expect PASS. Each task ends with `bash scripts/test.sh` green.

## Facts checked against the code

- `orderPage(` has one caller: `src/orders/routes.ts:63`, in `GET /orders/:id`. No other caller needs the new parameter.
- `POST /api/orders/:id/invoice` returns status 201 with the invoice JSON (`netCents`, `taxCents`, `totalCents`). `POST /orders/:id/invoice` redirects (303) to `/invoices/<id>`.
- The invoice needs the real invoice service (`startInvoiceService()` in `test/helpers/invoice-service.ts`, which runs `python3`), passed to `startApp({ invoiceServiceUrl })`.
- `WIDGET` in `test/helpers/fixtures.ts` has stock 20, price 1250, tax rate 2000. `newProduct` accepts overrides. Ship tests pass an explicit stock anyway.
- Line tax is `round_half_up(quantity × unitPrice × taxRate / 10000)` (`lineTaxCents`). Shipping is 750 cents.

## Task 1: the three amounts on the order page

Covers AC1 to AC5 and AC8 (the list is only checked, not changed).

Files:
- `test/orders.test.ts`: new tests in the `describe('order pages')` block.
- `src/orders/pages.ts`: `orderPage(order, products, totals: Totals)`.
- `src/orders/routes.ts`: the `GET /orders/:id` handler.

### 1a. Failing tests

Add `shows the net with shipping, the tax and the total on every status`:
- `const product = await newProduct(app, { priceCents: 1000, taxRate: 2000, stock: 10 })`.
- Four orders, each with one line of quantity 2 (line net 2000, line tax 400 at 20%):
  - draft: `newOrder(app)` plus the line, no place;
  - placed: the same, then `app.form(`${path}/place`)`;
  - shipped: placed, then `app.form(`${path}/ship`, SHIPMENT)`;
  - cancelled: a draft, then `app.form(`${path}/cancel`)`.
- For each page, the literal expected values are: net `27.50` (2000 + 750), tax `4.00`, total `31.50` (2750 + 400).
- Check the order of the labels: `indexOf('Net, with shipping') < indexOf('>Tax<') < indexOf('>Total<')`, and that each amount follows its label.
- Check that the summary has exactly three rows. Take the HTML from the end of the lines table to the actions block: `const page = (await app.get(path)).text; const summary = page.slice(page.indexOf('</table>'), page.indexOf('<div class="actions">'))`. Then `expect((summary.match(/<dt>/g) ?? []).length).toBe(3)`. A "Line total" or "Subtotal" row would make this count 4.

Add `rounds the tax half up, to the cent`:
- Product `priceCents: 25, taxRate: 1000`, one line of quantity 1. Line net 25, line tax 25 × 1000 / 10000 = 2.5 cents, which rounds half up to 3 cents. Bankers' rounding would give 2, so this input tells the two apart.
- Literal expected values: net `7.75` (25 + 750 = 775), tax `0.03`, total `7.78` (775 + 3 = 778).

Run `bash scripts/test.sh`. Expected: both new tests FAIL, because the page has no `Net, with shipping` text. All existing tests pass.

### 1b. Implement

- `src/orders/pages.ts`: add `totals: Totals` to `orderPage` (type from `../pricing/price.js`). After the lines `</div>` and before the invoice link, render a `<dl>` with `Net, with shipping` / `formatCents(totals.netCents)`, `Tax` / `formatCents(totals.taxCents)`, `Total` / `formatCents(totals.totalCents)`. Use the same markup as `src/invoices/pages.ts` lines 44 to 51. No arithmetic on the page.
- `src/orders/routes.ts`: in the `GET /orders/:id` handler, `const order = await getOrder(pool, id)` and `orderPage(order, await listProducts(pool), orderTotals(order.lines))`. Import `orderTotals` from `../pricing/price.js`. The handler does not call the invoice service.

Run `bash scripts/test.sh`. Expected: all tests pass, including the two new ones and `takes an order from new to shipped through the forms`. Run `npm run build`. Expected: passes.

Commit message: `feat: show net with shipping, tax and total on the order page`.

## Task 2: the amounts match the invoice; the page works while the invoice service is down

Covers AC6 and AC7.

Files:
- `test/orders.test.ts`: a new `describe('order page and invoice', ...)` block with its own app and stub, so the shared `app` is untouched.
- `test/invoice-service-down.test.ts`: one new `it` outside the `it.each` rows.

### 2a. Tests

In `test/orders.test.ts`, the new `describe` creates `const stub = await startInvoiceService()` and `const app = await startApp({ invoiceServiceUrl: stub.url })` in `beforeAll`, and calls `app.stop()` and `stub.stop()` in `afterAll`. Its test `shows the invoice's amounts for placed and shipped orders`:
- One product with `priceCents: 333, taxRate: 1500` (fractional tax: 333 × 15% = 49.95 → 50), and one with `priceCents: 25, taxRate: 1000` (half-up case). Put both on each order.
- For a placed order and a shipped order (ship with `SHIPMENT`), first create the invoice with `app.post(`/api/orders/${order.id}/invoice`)` and expect 201. Then re-read the order page with `app.get(path)` (after the invoice exists, not before).
- Assert that the page text contains the three amounts from the invoice JSON, formatted with `formatCents` from `src/shared/text.ts`, after their labels. This is a comparison against the stored invoice, not a hard-coded value.

In `test/invoice-service-down.test.ts`, add `it('shows the amounts on the order page while the invoice service is down', ...)`, outside the `it.each` rows (those keep asserting 502 on the invoice routes):
- `const stub = await startFixedService(500, '{}')` then `await stub.stop()` so that the URL refuses connections, as the "is down" row does.
- `const app = await startApp({ invoiceServiceUrl: stub.url })`; `placedOrder(app, (await newProduct(app)).id)`; `app.get(`/orders/${order.id}`)` expects status 200 and the text contains `Net, with shipping`, `Tax` and `Total`.
- `finally`: `app.stop()`.

Run `bash scripts/test.sh`. Expected: both new tests PASS, because Task 1 already renders the amounts. To check that they can fail, comment out the summary `<dl>` in `src/orders/pages.ts` once and run `bash scripts/test.sh`: expect both new tests to FAIL. Then restore the `<dl>`, run again and expect PASS. Only the restored code is committed.

Commit message: `test: order page matches the invoice, also while the invoice service is down`.

## Task 3: list and whole-change checks

Covers AC8 and AC9. No file changed.

- Read `src/orders/pages.ts`: `ordersPage` is unchanged (`git diff main -- src/orders/pages.ts` changes only `orderPage`).
- Run `bash scripts/test.sh`. Expected: all pass.
- Run `npm run build`. Expected: passes.

No commit in this task unless a fix is needed.

## Notes for the build

- Money formats through `formatCents` only; no currency symbol.
- Reuse `newProduct`, `newOrder`, `placedOrder` and `SHIPMENT` from `test/helpers/orders.ts`.
- No secrets or environment values in tests, commits or comments.
- Do not change `src/orders/store.ts`, `src/invoices/*`, `ordersPage`, `invoice-service/`, or any migration.
