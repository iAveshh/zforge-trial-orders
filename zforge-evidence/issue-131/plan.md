# Pay several invoices with one payment: implementation plan (issue-131)

Spec: `zforge-evidence/issue-131/spec.md`. Tier: high.

## Ground rules

- **Migration number: 022, not 021.** The spec says `021`; the repository owner asked on PR 157, after the spec was written, for `022`, because `021` belongs to #143. #143 is merged and `db/migrations/021_product_barcode.sql` is there. Everything the spec says about the `021` file (rollback included) applies to `022`.
- **The failed-payment log line (#133, merged).** `payInvoice` now takes `chargeFn`, reads the customer before the charge and writes a `payment failed` line. All of that stays, and the new call writes the same line, one for each invoice with a share. This is asked for in the revision of this plan; the spec does not mention it. `test/payment-failed-log.test.ts` must pass unchanged.
- Commands: only `bash scripts/test.sh` (type check, vitest, pytest; no single-file runs), `npm run build` and `bash scripts/install.sh`. The database variables `ZFORGE_DB_*` are already set; do not start services or hard-code values.
- Because the test script type-checks first, a test that imports a missing module or export fails at the type check.
- Every task ends with `bash scripts/test.sh` passing and `npm run build` passing.

## Task 1: migration 022

Files: create `db/migrations/022_payments_per_invoice.sql`, `test/payments-migration.test.ts`.

1. Write the failing test. Follow `test/order-source-migration.test.ts` (same `beforeEach`, `afterEach` and `copyUpTo` helper, `createEmptyDatabase`, folder under `zforge-work/`):
   - `copyUpTo(21)`, `migrate`.
   - Insert with SQL a customer, a placed order, an invoice with `INSERT INTO invoices (number, order_id, net_cents, tax_cents, total_cents, issued_at) VALUES ('INV-2026-00001', <order id>, 1000, 0, 1000, now())` (`shipping_cents` has a default) and one payment with `INSERT INTO payments (invoice_id, amount_cents, status, provider_reference) VALUES (<invoice id>, 400, 'succeeded', 'pay_first')`.
   - `copyUpTo(22)`; expect `await migrate(db.pool, folder)` to equal `['022_payments_per_invoice.sql']`.
   - Insert a second `succeeded` payment of 600 for the same invoice (`provider_reference` `'pay_second'`); expect it to resolve and two rows to exist.
   - Expect `SELECT indexname FROM pg_indexes WHERE tablename = 'payments'` to contain `payments_invoice` and not `payments_one_success`.
2. Run `bash scripts/test.sh`. Expected: this test fails (`migrate` returns `[]`).
3. Create the migration:
   ```sql
   -- An invoice can be paid in parts, so it may have several succeeded payments.
   DROP INDEX payments_one_success;
   CREATE INDEX payments_invoice ON payments (invoice_id);
   ```
4. Run `bash scripts/test.sh` and `npm run build`. Expected: both pass (the existing single payment still locks the row and checks the status).

Commit: `feat: allow several succeeded payments per invoice (migration 022)`

## Task 2: the split

Files: create `src/payments/split.ts`, `test/payments-split.test.ts`.

1. Write the failing test, importing `splitAmount` from `../src/payments/split.js`:
   - `splitAmount(10000, [10000, 10000, 10000])` equals `[3334, 3333, 3333]` (tie goes to the lower index).
   - `splitAmount(5, [1, 2, 4])` equals `[1, 1, 3]` (largest remainders, not lowest index).
   - `splitAmount(7, [1, 2, 4])` equals `[1, 2, 4]`.
   - `splitAmount(1, [5000, 5000])` equals `[1, 0]`.
   - With `m = Number.MAX_SAFE_INTEGER`: `splitAmount(m, [m, m])` equals `[(m + 1) / 2, (m - 1) / 2]`.
2. Run `bash scripts/test.sh`. Expected: type check fails, module not found.
3. Implement:
   ```ts
   /**
    * Splits an amount over open amounts in proportion, by largest remainder, ties to the earlier entry.
    * The caller gives the entries in ascending invoice id, with 0 < amountCents <= their sum.
    */
   export function splitAmount(amountCents: number, openCents: number[]): number[] {
     const amount = BigInt(amountCents);
     const open = openCents.map((value) => BigInt(value));
     const sum = open.reduce((total, value) => total + value, BigInt(0));
     const shares = open.map((value) => (amount * value) / sum);
     const rest = open.map((value) => (amount * value) % sum);
     const left = Number(shares.reduce((remaining, share) => remaining - share, amount));
     const order = open
       .map((_, index) => index)
       .sort((a, b) => (rest[a] === rest[b] ? a - b : rest[a]! > rest[b]! ? -1 : 1));
     for (const index of order.slice(0, left)) shares[index] = shares[index]! + BigInt(1);
     return shares.map(Number);
   }
   ```
4. Run `bash scripts/test.sh` and `npm run build`. Expected: both pass.

Commit: `feat: split an amount over open invoices`

## Task 3: the single payment charges the open cents

Files: create `src/invoices/open.ts`, `test/payments-open.test.ts`; change `src/invoices/store.ts` (`payInvoice`, `logFailedPayment`).

1. Write the failing test (`startInvoiceService`, `startApp`, `placedOrder` with a product of price 1250, tax 2000, quantity 2, so the total is 3750, as in `test/invoices.test.ts`). Spy on `console.log` in `beforeEach` with an empty implementation and `vi.restoreAllMocks()` in `afterEach`, as `test/payment-failed-log.test.ts` does. Each case uses a new invoice; "partly paid" means a `succeeded` payment of 1000 inserted with SQL (`provider_reference` unique per invoice, for example `pay_seed_<id>`).
   - Partly paid: `POST /api/invoices/:id/pay` with `tok_ok` answers 200, `payment.amountCents` 2750, `invoice.status` `paid`, and the succeeded sum is 3750. No `payment failed` line.
   - Keys of `invoice` in the answer do not include `paidCents` or `openCents` (shape unchanged).
   - A second call answers 409 `already_paid`.
   - An invoice whose status is set to `paid` with SQL and has no payment rows answers 409 `already_paid`.
   - `declined` and `error` rows do not count: after a `tok_declined` call, `tok_ok` charges 3750.
   - Partly paid, `tok_declined`: 409 `payment_declined`, and `log.mock.calls` equals one line `payment failed invoice=<number> order=<order id> customer=<customer id> amountCents=2750 status=declined reference=<reference of the new row>`.
   - Partly paid, `payInvoice(app.db.pool, id, 'tok_secret', provider)` with a `provider` that throws: rejects with the same error, `provider` called with `('tok_secret', 2750)`, one line with `amountCents=2750 status=no_answer reference=none`, no new row.
2. Run `bash scripts/test.sh`. Expected: the partly paid cases fail (3750 charged and logged, not 2750).
3. Create `src/invoices/open.ts`:
   ```ts
   import type pg from 'pg';

   /** What is still open. A paid invoice has nothing open, whatever its payment rows say. */
   export function openCents(invoice: { status: 'open' | 'paid'; totalCents: number }, paidCents: number): number {
     return invoice.status === 'paid' ? 0 : Math.max(0, invoice.totalCents - paidCents);
   }

   /** The succeeded payments of a list, added up. */
   export function paidCentsOf(payments: { status: string; amountCents: number }[]): number {
     return payments.reduce((sum, payment) => (payment.status === 'succeeded' ? sum + payment.amountCents : sum), 0);
   }

   /** Paid cents by invoice id. Call it in its own statement, after the invoices are locked. */
   export async function paidByInvoice(client: pg.PoolClient, ids: number[]): Promise<Map<number, number>> {
     const result = await client.query(
       `SELECT invoice_id AS id, sum(amount_cents)::bigint AS paid FROM payments
        WHERE invoice_id = ANY($1::int[]) AND status = 'succeeded' GROUP BY invoice_id`,
       [ids],
     );
     return new Map(result.rows.map((row) => [row.id, row.paid]));
   }
   ```
   `::bigint` matters: `sum(bigint)` is `numeric`, which `pg` returns as text.
4. In `src/invoices/store.ts`, give `logFailedPayment` the amount as a parameter:
   ```ts
   function logFailedPayment(
     invoice: Pick<Invoice, 'number' | 'orderId'>,
     customerId: number,
     amountCents: number,
     status: string,
     reference: string,
   ): void {
     console.log(
       `payment failed invoice=${invoice.number} order=${invoice.orderId} customer=${customerId}` +
         ` amountCents=${amountCents} status=${status} reference=${reference}`,
     );
   }
   ```
5. In `payInvoice` keep the `chargeFn` parameter, the locking `SELECT ... FOR UPDATE`, the customer read, the try/catch and both `logFailedPayment` calls, with their comments. Replace the `status === 'paid'` check (the customer read stays after the new check) by:
   ```ts
   const open = openCents(invoice, (await paidByInvoice(client, [id])).get(id) ?? 0);
   if (open === 0) throw conflict('already_paid', 'The invoice is already paid');
   ```
   Call `chargeFn(cardToken, open)`, not `charge(...)`. Pass `open` to both `logFailedPayment` calls and insert it as `amount_cents`. A succeeded charge marks the invoice `paid` as today. Change the doc comment to "Pays what is open on the invoice. Every attempt is recorded, also one that did not succeed."
6. Run `bash scripts/test.sh` and `npm run build`. Expected: both pass, `test/payment-failed-log.test.ts` unchanged.

Commit: `feat: a single payment charges only the open amount`

## Task 4: POST /api/payments

Files: create `src/invoices/input.ts`, `test/payments.test.ts`; change `src/invoices/store.ts` (add `payInvoices`), `src/invoices/routes.ts`.

1. Write the failing test `test/payments.test.ts`.
   - Watch the card charge as `test/payment-failed-log.test.ts` mocks the provider: `vi.mock('../src/payments/provider.js', ...)` returning `{ ...actual, charge: vi.fn(actual.charge) }`. In `beforeEach`, `vi.mocked(charge).mockClear().mockImplementation(actual.charge)` (get `actual` with `vi.importActual`), and spy on `console.log` with an empty implementation; restore it in `afterEach` with `log.mockRestore()`. Every case that spies on `console.error` restores that spy too.
   - Helpers: `newCustomer()` posts `CUSTOMER` to `/api/customers`; `invoiceOf(customerId, priceCents)` makes a product (`taxRate: 0`, `stock: 100`), an order of that customer, one line of quantity 1, places and invoices it. A price of 10000 gives a total of exactly 10000 (free shipping). Do not use `newOrder`, which makes a new customer each time.
   - `payMany(invoiceIds, amountCents, cardToken = 'tok_ok')` posts to `/api/payments`.
   - `failedLines()` as in `test/payment-failed-log.test.ts`; `expectedLine(invoice, amountCents, status, reference)` builds the same line from the invoice's number, order id and customer id.
   - Cases:
     - Three invoices of 10000, amount 10000, ids sent as `[c, a, b]`: 200; `payments` equals `[{invoiceId: a, amountCents: 3334}, {b, 3333}, {c, 3333}]`; `invoices` equals `[{id: a, paidCents: 3334, status: 'open'}, ...]`; `charge` called once with `('tok_ok', 10000)`; 3 rows with one distinct `provider_reference` adding to 10000. Then amount 20000 on the same three: 200, all `paid`, each `paidCents` 10000.
     - Earlier part payment: invoices of 10000 and 20000; pay 5000 on the first alone; pay 5000 on both: shares 1000 and 4000.
     - Amount 1 on two invoices: shares 1 and 0, both listed, only one row.
     - 400 `invalid_input`: no `cardToken`, numeric token, token of 201 characters; amount missing, 0, 1.5, `"100"`, `Number.MAX_SAFE_INTEGER + 2`; `invoiceIds` missing, not a list, `[]`, 101 different ids, `[a, a]`, `[0]`, `["1"]`, `[1.5]`, `[2147483648]`.
     - Order of refusals: 100 unknown ids gives 404; an unknown id with invoices of two customers gives 404 `not_found`; two customers with an amount above the open sum gives 409 `mixed_customers`; open sum exceeded (and `Number.MAX_SAFE_INTEGER`) gives 409 `too_much`; only fully paid invoices give 409 `too_much` for amount 1 and for a large one; paid plus open gives 409 `already_paid` for an amount up to the open sum and `too_much` above it. The 404 cases also assert the message `Invoice not found`, which tells them apart from a missing route (`Page not found`).
     - In every 400, 404 and 409 case above: `charge` not called, payment rows and invoice statuses unchanged.
     - `tok_declined` gives 409 `payment_declined` and `tok_error` 502 `payment_failed`, each on three invoices of 10000 with amount 10000: a row with that status per invoice with a share, one reference per attempt; no invoice status or paid cents changes; `log.mock.calls` equals exactly three lines in ascending invoice id with `amountCents` 3334, 3333, 3333 and that reference.
     - Declined after a part payment: the line's `amountCents` is the share of the open cents (invoices of 10000 and 20000, 5000 paid on the first, `tok_declined` for 5000: 1000 and 4000).
     - Share of 0: `tok_declined` with amount 1 on two invoices writes one line, for the first invoice only.
     - Provider throws, direct call `payInvoices(app.db.pool, 'tok_secret', 10000, ids, provider)`: rejects with the same error; `provider` called once with `('tok_secret', 10000)`; one line per share with `status=no_answer reference=none`; no rows, no status change. With amount 1 on two invoices: one line.
     - Provider throws through the API (`vi.mocked(charge).mockRejectedValueOnce(...)`, `console.error` silenced): 500 `internal_error`, the same lines, no rows.
     - Attempt cannot be recorded (`ALTER TABLE payments ADD CONSTRAINT refuse_new CHECK (false) NOT VALID`, dropped in a `finally`; `console.error` silenced): `tok_declined` answers 500 and the lines are still written.
     - Success writes no `payment failed` line.
     - In every case that writes a line, no line contains the card token or any non-empty value of `CUSTOMER` (name, email, address).
     - Access, with `send` of `test/helpers/access.ts`: a customer account (made with `createAccount` and `createSession`) gets 403 `not_allowed`; no token gets 401 `sign_in_required`; no rows.
     - Concurrency, with `charge` delayed 50 ms before calling `actual.charge`:
       - two shared payments of the full sum with ids in opposite order: statuses `[200, 409]`, succeeded sum equals the total, `charge` called once;
       - five payments of 8000 on three invoices of 10000: three 200, two 409 `too_much`, succeeded sum 24000, no invoice above its total;
       - `POST /api/invoices/:id/pay` together with a shared payment of the full sum: statuses `[200, 409]`, no invoice above its total.
2. Run `bash scripts/test.sh`. Expected: type check fails, `store.js` has no export `payInvoices`.
3. Create `src/invoices/input.ts`:
   ```ts
   import { invalid } from '../http/errors.js';
   import { MAX_ID, type Fields } from '../http/input.js';

   const MAX_INVOICES = 100;

   /** 1 to 100 different invoice ids. */
   export function readInvoiceIds(fields: Fields): number[] {
     const value = fields.invoiceIds;
     if (!Array.isArray(value) || value.length < 1 || value.length > MAX_INVOICES) {
       throw invalid(`Invoice ids must be a list of 1 to ${MAX_INVOICES}`);
     }
     const ids = value.filter((id): id is number => Number.isInteger(id) && id >= 1 && id <= MAX_ID);
     if (ids.length !== value.length) throw invalid('Each invoice id must be a positive whole number');
     if (new Set(ids).size !== ids.length) throw invalid('An invoice id is repeated');
     return ids;
   }
   ```
4. Add to `src/invoices/store.ts` (import `openCents`, `paidByInvoice` and `splitAmount`):
   ```ts
   /** One charge over several invoices of one customer, split by what is open. Every attempt is recorded. */
   export async function payInvoices(
     pool: pg.Pool,
     cardToken: string,
     amountCents: number,
     invoiceIds: number[],
     chargeFn: (cardToken: string, amountCents: number) => Promise<Charge> = charge,
   ) {
     const ids = [...invoiceIds].sort((a, b) => a - b);
     const result = await inTransaction(pool, async (client) => {
       // Locked in ascending id, so that two payments take turns and cannot deadlock.
       const found = await client.query(
         `SELECT ${COLUMNS} FROM invoices WHERE id = ANY($1::int[]) ORDER BY id FOR UPDATE`,
         [ids],
       );
       const invoices: Invoice[] = found.rows;
       if (invoices.length < ids.length) throw notFound('Invoice');
       // Read before the provider is asked, without locking the orders.
       const owners = await client.query(
         `SELECT DISTINCT o.customer_id AS "customerId" FROM invoices i JOIN orders o ON o.id = i.order_id
          WHERE i.id = ANY($1::int[])`,
         [ids],
       );
       if (owners.rows.length > 1) throw conflict('mixed_customers', 'The invoices belong to more than one customer');
       const customerId: number = owners.rows[0].customerId;
       const paid = await paidByInvoice(client, ids);
       const open = invoices.map((invoice) => openCents(invoice, paid.get(invoice.id) ?? 0));
       if (amountCents > open.reduce((sum, value) => sum + value, 0)) {
         throw conflict('too_much', 'The amount is more than is open on these invoices');
       }
       if (open.includes(0)) throw conflict('already_paid', 'One of the invoices is already paid');
       const shares = splitAmount(amountCents, open);
       const logFailed = (status: string, reference: string) => {
         for (const [index, invoice] of invoices.entries()) {
           const share = shares[index]!;
           if (share > 0) logFailedPayment(invoice, customerId, share, status, reference);
         }
       };
       let attempt: Charge;
       try {
         attempt = await chargeFn(cardToken, amountCents);
       } catch (error) {
         // The error's text stays out of the line: it could hold the card token.
         logFailed('no_answer', 'none');
         throw error;
       }
       // Written before the attempts are recorded, so that they are there even when recording fails.
       if (attempt.status !== 'succeeded') logFailed(attempt.status, attempt.reference);
       const succeeded = attempt.status === 'succeeded';
       const answer = {
         payments: [] as { invoiceId: number; amountCents: number }[],
         invoices: [] as { id: number; paidCents: number; status: Invoice['status'] }[],
       };
       for (const [index, invoice] of invoices.entries()) {
         const share = shares[index]!;
         if (share > 0) {
           await client.query(
             `INSERT INTO payments (invoice_id, amount_cents, status, provider_reference) VALUES ($1, $2, $3, $4)`,
             [invoice.id, share, attempt.status, attempt.reference],
           );
         }
         const settled = succeeded && share === open[index];
         if (settled) await client.query(`UPDATE invoices SET status = 'paid' WHERE id = $1`, [invoice.id]);
         answer.payments.push({ invoiceId: invoice.id, amountCents: share });
         answer.invoices.push({
           id: invoice.id,
           paidCents: (paid.get(invoice.id) ?? 0) + (succeeded ? share : 0),
           status: settled ? 'paid' : invoice.status,
         });
       }
       return { status: attempt.status, answer };
     });
     // Thrown after the commit, so that the attempt stays recorded.
     checkCharged(result.status);
     return result.answer;
   }
   ```
   Move the two `throw` lines at the end of `payInvoice` into `function checkCharged(status: PaymentStatus): void` and use it in both.
5. In `src/invoices/routes.ts` add (import `payInvoices`, `readWhole` and `readInvoiceIds`):
   ```ts
   {
     method: 'POST',
     path: '/api/payments',
     handle: async ({ pool, fields }) => ({
       json: await payInvoices(
         pool,
         readText(fields, 'cardToken', 'Card token'),
         readWhole(fields, 'amountCents', 'Amount', { min: 1, max: Number.MAX_SAFE_INTEGER }),
         readInvoiceIds(fields),
       ),
     }),
   },
   ```
   No `customerAllowed`, so a customer gets 403. The route-list tests (`access-gate`, `access-customer`, `staff-session`) pick the route up by themselves and need no edit.
6. Run `bash scripts/test.sh` and `npm run build`. Expected: both pass, `test/payment-failed-log.test.ts` unchanged.

Commit: `feat: pay several invoices with one payment`

## Task 5: invoice page shows paid and open

Files: change `src/invoices/pages.ts`; add cases to `test/payments.test.ts`.

1. Write failing tests, for an invoice of total 10000 with 1000 paid through `/api/payments`:
   - The staff page matches `<dt>Paid</dt>\s*<dd>10\.00</dd>` and `<dt>Open</dt>\s*<dd>90\.00</dd>`, contains `<button>Pay 90.00</button>`, and lists `10.00, succeeded`.
   - The customer's own view (`send` with the customer token) shows both rows and no `/pay` form.
   - After paying the rest: `Paid` 100.00, `Open` 0.00, no form.
   - After a shared payment over two invoices, each page lists only its own share.
2. Run `bash scripts/test.sh`. Expected: these fail (no `Paid` row).
3. In `invoicePage`, import `openCents` and `paidCentsOf` from `./open.js`, compute `const paid = paidCentsOf(payments); const open = openCents(invoice, paid);`, add after the Total `<dd>`:
   ```ts
   <dt>Paid</dt>
   <dd>${formatCents(paid)}</dd>
   <dt>Open</dt>
   <dd>${formatCents(open)}</dd>
   ```
   and make the button `<button>Pay ${formatCents(open)}</button>`. The form stays shown only for staff and status `open`.
4. Run `bash scripts/test.sh` and `npm run build`. Expected: both pass.

Commit: `feat: show paid and open amounts on the invoice page`

## Task 6: documentation

Files: change `docs/api.md`, `README.md`, `test/docs.test.ts`.

1. Add to `test/docs.test.ts`: `API` contains `POST /api/payments`, `` `too_much` `` and `` `mixed_customers` ``; `README` does not contain `One payment pays one whole invoice` and contains `one line for each invoice with a share`.
2. Run `bash scripts/test.sh`. Expected: the new test fails.
3. `docs/api.md`:
   - Change the sentence about `POST /api/invoices/:id/pay` to say it pays what is open on the invoice.
   - After it, describe `POST /api/payments`: admin and staff; the request and answer example of the spec; field limits; entries in ascending invoice id; the split rule; a share of 0 is listed and not stored; the five refusals in the spec's order with status and code, including when `too_much` and when `already_paid` answers; a declined or failed charge is recorded and changes no invoice; a repeated request charges again while enough is open.
   - Add `POST /api/payments` to the calls of `invalid_input`, `too_large`, `foreign_origin`, `not_found` (marked "(invoice)"), `already_paid`, `payment_declined`, `payment_failed` and `internal_error`. Extend the `already_paid` text: with several invoices, one of them has nothing open.
   - Add rows `too_much` (409, the amount is above what is open on the named invoices; nothing is charged or saved) and `mixed_customers` (409, the invoices belong to more than one customer; nothing is charged or saved), both for `POST /api/payments`.
4. `README.md`:
   - Replace "One payment pays one whole invoice." with "One payment can cover several invoices of one customer and may be less than what is open; it is split in proportion to what is open on each. An invoice is paid when nothing is open." Keep the rest of the bullet.
   - In the bullet about the `payment failed` line, add after the sentence with the example: "A payment over several invoices writes one line for each invoice with a share, with that invoice's number, order and share as `amountCents` and the same reference in each. `amountCents` is what was to be paid on that invoice, which can be less than its total."
5. Run `bash scripts/test.sh` and `npm run build`. Expected: both pass.

Commit: `docs: describe payments over several invoices`

## Acceptance criteria

| Criterion | Task |
|---|---|
| 1 one charge, one reference, sum | 4 |
| 2 proportional split, earlier part payments | 2, 4 |
| 3 answer shape | 4 |
| 4 `paid` exactly when nothing is open | 3, 4 |
| 5 `too_much` | 4 |
| 6 `mixed_customers` | 4 |
| 7 `invalid_input`, `not_found`, paid invoices | 4 |
| 8 declined and failed | 4 |
| 9 concurrent payments | 1, 3, 4 |
| 10 single payment of a partly paid invoice | 3 |
| 11 invoice page | 5 |
| 12 customer 403, no session 401 | 4 |
| Revision: `payment failed` lines | 3, 4, 6 |

## Deploy and rollback notes

As in the spec, with `022` for `021`: keep the migration file in any rollback, and before a code-only rollback settle or block open invoices that have succeeded payments.
