# Plan: refuse an order line with a quantity of zero or less (issue-8)

Tier: medium. Tasks: 2. Spec: `zforge-evidence/issue-8/spec.md`.

Project commands used (from `zforge.yaml`): tests `bash scripts/test.sh`; build `npm run build`; install `bash scripts/install.sh` (only if dependencies are missing). The tests read their database variables from the environment; this plan does not set or reference their values.

Facts checked while planning:
- `POST /api/orders/:id/lines` and `POST /orders/:id/lines` both call `add` in `src/orders/routes.ts`, which calls `readLine` (`src/orders/input.ts`). The form route passes its fields through `formWhole` first.
- `formWhole` (`src/http/input.ts`) returns NaN for anything that is not an integer string, and `readWhole` refuses NaN as "must be a whole number", so text and fractions stay refused on both paths.
- `readWhole` with `min: 1` throws "Quantity must be at least 1" (400, `invalid_input`).
- The API add call returns the whole order with `lines` (the existing test at line 27 reads `response.json.lines`).
- There is no `GET /api/orders/:id`. The list `GET /api/orders` does NOT carry lines (`listOrders` selects the summary only). To check that a line was saved, read the `/orders/:id` page and look for the line row `<td class="name">` with the product name. The product picker on the same page lists product names as `<option>` text, so the check uses `<td class="name">` only.
- `src/seed.ts` exists.

## Task 1: refuse quantities of zero or less, through the API and the form

Covers acceptance criteria 1 to 6.

Files:
- `test/orders.test.ts` (the `it.each` at line 109, and `describe('order pages')`)
- `src/orders/input.ts` (line 12)

Steps (tests first):
1. Create the probe product with a unique name in the tests that check "no line was saved", for example `newProduct(app, { name: 'Quantity probe' })`.
2. In the `it.each` at line 109, add two rows: `['zero', 0]` and `['minus five', -5]`. Leave the existing rows unchanged. In the test body, after `expect(response.status).toBe(400)`, add `expect(response.json.error.code).toBe('invalid_input');` and `expect((await app.get(`/orders/${order.id}`)).text).not.toContain('<td class="name">Quantity probe</td>');` (use the probe product in the `it.each` body).
3. Add `it('adds a line with quantity 1 through the API', ...)` in `describe('orders')`: create a product and a draft order; POST `{ productId: product.id, quantity: 1 }` to `/api/orders/:id/lines`; expect status 201 and `response.json.lines` to contain one line with `quantity: 1`.
4. Add `it('shows the reason when a quantity is zero or less', ...)` and `it('adds a line with quantity 1 through the order form', ...)` in `describe('order pages')`. The first: create the probe product and a draft order; for each of `'0'` and `'-5'`, submit `app.form(`/orders/${order.id}/lines`, { productId: String(probe.id), quantity: q })`; expect status 400, `response.text` to contain `Quantity must be at least 1`, and the order page not to contain `<td class="name">Quantity probe</td>`. The second: submit `app.form(`/orders/${order.id}/lines`, { productId: String(product.id), quantity: '1' })` on a new draft; expect status 303 and `location` to equal `/orders/${order.id}`.
5. Run `bash scripts/test.sh`. Expected result before the source change: the zero and minus-five rows of the `it.each` FAIL (status 201, not 400); the form refusal test FAILS (status 303, not 400); the two quantity-1 tests PASS, since they describe behaviour that stays. All other rows PASS. Record the failing tests.
6. In `src/orders/input.ts` line 12, change `quantity: readWhole(fields, 'quantity', 'Quantity', { max: MAX_QUANTITY }),` to `quantity: readWhole(fields, 'quantity', 'Quantity', { min: 1, max: MAX_QUANTITY }),`. No other source file changes: the form route already reaches `readLine`, and `src/app.ts` already renders the thrown `AppError` as a 400 page.
7. Run `bash scripts/test.sh`. Expected result: all tests PASS, including the fraction, text, too-large (100,001) and missing rows, which still return 400 as before.

Commit message: `Refuse order line quantities below 1 (issue-8)`

## Task 2: full check

Covers the spec's risk note on seed data and test helpers.

Steps:
1. Run `npm run build`. Expected result: passes.
2. Run `bash scripts/test.sh`. Expected result: passes.
3. Read `src/seed.ts` and `test/helpers/orders.ts` and confirm they add lines only with positive quantities. Expected result: no line with quantity 0 or less. If a helper does, stop and comment on the PR rather than changing its meaning.

No new commit is needed unless Step 3 changes a file.

## Rollback

Revert the one-line change in `src/orders/input.ts` and the added tests. No data migration is involved.

## Notes

- Lines already saved are not changed (spec non-goal).
- The upper bound `MAX_QUANTITY` (100,000) and the other refusals are not changed.
