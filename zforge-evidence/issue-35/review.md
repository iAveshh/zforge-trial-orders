# Review: issue-35 (customer prices on an order line)

Reviewed: `git diff origin/main...HEAD` for `src/orders/store.ts`, `test/order-line-prices.test.ts`, `test/orders.test.ts`, `docs/api.md`, `README.md`.

## Spec compliance

- AC1 (list price on a new line): `addLine` SQL uses `COALESCE(lp.price_cents, p.price_cents)` through a left join on `price_list_prices` for the customer's `price_list_id`. Covered by `test/order-line-prices.test.ts` ("a customer whose list has the product gets the list price on a new line") and `test/orders.test.ts` (API call, 420 cents).
- AC2 (product not on the list): covered by "a customer whose list does not contain the product gets the normal product price".
- AC3 (no list): covered by "a customer with no list gets the normal product price on a new line".
- AC4 (list change or list removal does not change existing lines or the total): covered by "keeps the list price of a line when the list price changes or the list is removed".
- AC5 (product price change does not change existing lines): covered by "keeps the price of a line when the product price changes".
- AC6 (single statement after the order row lock; uncommitted list change on a second connection): `lockOrder` runs `SELECT ... FOR UPDATE` before the insert, and the insert is one statement. Covered by "stores the committed list price and does not wait for the open change", which holds an uncommitted UPDATE, checks the first line gets 420, commits, then checks the next line gets 480.
- AC7 (missing product gives `not_found`, no row; one line for a product on the list): covered by "refuses a missing product with not_found and saves no line" and "a product on the list gives exactly one line". The left join cannot duplicate rows because `price_list_prices` has one row per list and product.
- AC8 (non-draft refused with `not_draft`, nothing saved): covered by "refuses a line on an order that is placed, with not_draft, and saves no line".
- AC9 (docs and README): `docs/api.md` has the rule under the lines call; `README.md` "How it works" no longer says the line copies the product's price and states the same rule.
- AC10: `bash scripts/test.sh` exits 0 (306 tests in 24 files, typecheck included); `npm run build` exits 0 (see `test-result.json`).

No unrelated source changes. The diff touches only the files the spec names, plus the workflow's own evidence folder.

## Correctness and code quality

- The SQL is parameterised (`$1`, `$2`, `$3`). Behaviour without a list or with a product that is not on the list is the same as before.
- The `WHERE o.id = $1` with the `JOIN products p ON p.id = $2` keeps the missing-product case returning zero rows, so the existing `notFound` path still works.
- No dead code, no new dependency, no schema or migration change.

## Findings

1. Open, no change (note for the human reviewer): a list price of 0 cents is accepted by issue-34's rules, so a line would cost nothing. The spec records this in its Risks section as a deliberate choice that follows the list. Not fixed; it is a product decision, not a defect in this change.

No findings were fixed in this stage, so no fix commits were needed.
