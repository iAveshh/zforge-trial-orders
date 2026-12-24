# Review of issue-2 (show net with shipping, tax and total on the order page)

Range reviewed: `f0ed050..HEAD` (merge-base with origin/main, confirmed). Change list from `zforge-work/changed-files.txt`: `src/orders/pages.ts`, `src/orders/routes.ts`, `test/orders.test.ts`, `test/invoice-service-down.test.ts`.

## Reviews run

- `/code-review` (medium, report only, no --comment, no --fix): returned no findings. It checked the signature change and its single caller, invoice equality through the shared `orderTotals`, the `taxRate` field on lines, and the test imports.
- `/simplify`: run inline as a read of the diff against the four angles (reuse, simplification, efficiency, altitude), not as four separate agents, because the diff is about 110 lines. Reuse: the page uses the existing `orderTotals` and `formatCents`. Simplification: nothing dead or duplicated. Efficiency: no new I/O; the existing sequential `getOrder`/`listProducts` calls are unchanged. Altitude: the fix reuses the single pricing function. Result: already clean, no edits, no commit.
- `/security-review`: the skill was denied by the run's permission mode, so the security review was done manually; see `security.md`.

## Spec compliance

- AC1 (three labelled amounts, in order, every status, no other amount rows): met. `orderPage` adds one `<dl>` with exactly `Net, with shipping`, `Tax`, `Total`. The test "shows the net with shipping, the tax and the total on every status" counts three `<dt>` entries in the summary.
- AC2 (net = lines + flat 7.50 shipping): met. The amount comes from `orderTotals(order.lines).netCents`; the test expects 27.50 for 2 x 10.00 + 7.50.
- AC3 (tax per line, rounded half up): met by reuse of `orderTotals`. The test "rounds the tax half up, to the cent" expects 0.03 for 2.5 cents.
- AC4 (total = net + tax): met (the test expects 31.50 = 27.50 + 4.00).
- AC5 (draft, placed, shipped, cancelled): met; the same test loops over all four statuses.
- AC6 (equal to the invoice for placed and shipped orders): met. The test "shows the amounts of the invoice for placed and shipped orders" compares the page with the invoice response to the cent.
- AC7 (renders while the invoice service is unreachable): met. `GET /orders/:id` does not call the invoice service; the new test in `invoice-service-down.test.ts` stops the stub before starting the app and expects 200 with the three labels.
- AC8 (`/orders` unchanged): met. The diff touches only the `GET /orders/:id` handler in `routes.ts`.
- AC9 (existing and new tests pass): met. `test-result.json` shows exit 0 for `bash scripts/test.sh && npm run build`; 102 tests passed in 11 files.

## Correctness and code quality

- The page does not duplicate tax or shipping arithmetic; it calls `orderTotals`, as the design requires.
- `formatCents` is used for all three amounts and the values go through the `html` template like the other fields.
- No dead code and no unrelated changes in `src` or `test`.
- Edge case: an order with no lines shows net 7.50, tax 0.00, total 7.50. This is the consequence the spec states for `orderTotals`; no test covers it, and the spec does not require one.
- Error path: an unknown order id throws in `getOrder` before `orderTotals` runs, so the existing not-found behaviour is unchanged.

## Findings

- None needing a code change. Nothing was fixed in this run, so no commits were made.
- Nit (open, not blocking): the empty-order case (no lines) has no test. The spec describes it as a consequence of the existing function, so this is optional.
