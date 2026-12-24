# Review: issue-10 (sort the order list)

Reviewed: `git diff origin/main...HEAD` (the change is in `src/orders/pages.ts`, `src/orders/routes.ts`, `src/orders/sort.ts` (new), `src/orders/store.ts`, `test/orders.test.ts`, `test/sort.test.ts`) against `zforge-evidence/issue-10/spec.md`, at the current HEAD `3776171`. The review was read by hand; `/code-review` and `/simplify` were not run in this stage.

## Spec compliance

| Criterion | Evidence | Result |
| --- | --- | --- |
| AC1 Total column equals the order page total | `test/orders.test.ts` "shows in the Total column the total of the order page": the list's Total cells match the expected cents and each equals the order page's `Total` value; both paths call `orderTotals` on the same line fields | met |
| AC2 `sort=customer` A to Z, case-insensitive | `test/orders.test.ts` "sorts by customer name, ignoring case"; `test/sort.test.ts` | met |
| AC3 `sort=total` highest first | `test/orders.test.ts` "sorts by total, highest first" | met |
| AC4 `sort=date` newest first | `test/orders.test.ts` "sorts by date, newest first" | met |
| AC5 no sort is newest first | `test/orders.test.ts` "lists newest first with no sort, an empty, an unknown or a repeated sort" | met |
| AC6 empty or unknown value is 200 and newest first | same test as AC5 | met |
| AC7 column titles are links | `test/orders.test.ts` "shows the total column and a sort link for each column of the order list" | met |
| AC8 `/api/orders` unchanged | `test/orders.test.ts` "keeps the API list as it was: the same fields, newest first" asserts the exact key set of every order (including `customerId`, `createdAt` and `placedAt`), the newest-first order, and the `id`, `customerName`, `status`, `note` and `deliveryDate` values of the seeded orders. It does not compare values of `customerId`, `createdAt` or `placedAt`, nor the response bytes, because no pre-change response exists. The API route entry in `src/orders/routes.ts` is not in the changed lines, and the API route ignores the query string. `src/app.ts` and `src/http/router.ts` are not in the change: `src/app.ts` already passed the query string to every route on the base branch. | not verified |
| AC9 ties newest first | `test/sort.test.ts` tie cases for customer, total and date | met |

## Correctness

- `parseSort` returns `date` for a missing, empty, unknown or repeated `sort`, as the spec requires.
- `sortOrders` copies its input and falls back to newest first on ties, so the order is stable for the same data.
- `listLinesOf` uses a parameterised `ANY($1::int[])`, returns no entry for an order with no lines, and returns an empty map for an empty id list (no query runs).
- `orderTotals` reads only `quantity`, `unitPriceCents` and `taxRate`, the three fields `listLinesOf` selects, so the list's totals equal the order page's (AC1). The order page (`src/orders/routes.ts`) and the list both call `orderTotals`.
- `listOrders` (`src/orders/store.ts`) selects only the summary; the totals in `store.ts` line 70 belong to `listOrderExport` (the CSV export), so the list route does not repeat work the store already does.

## Code quality

- No dead code, no unrelated changes, no dependency change.
- Nit, open, not fixed: `listLinesOf` in `src/orders/store.ts` builds each order's array by spreading the previous array (`[...(lines.get(id) ?? []), line]`), which is quadratic in the lines of one order. Orders have few lines, so the cost is negligible; behaviour is unaffected.

## Open items for the human reviewer

- AC8 is "not verified" (see the table): the API test checks the key set, the order and some values, not a byte comparison with a pre-change response.
- Decision d-1 (spec open question 1): should a cancelled order show its total in the Total column, or a dash? The change shows the total, as the order page does. No answer is recorded.
- Decision d-2 (spec open question 2): should the active sort column be marked on the page? Not requested; not done.
- Nit: the quadratic array spread in `listLinesOf` (above).
- Evidence file: `git status` shows `zforge-evidence/issue-10/checkpoints.json` and `network.json` modified in the working tree. These are workflow-written files; this stage did not edit them by hand.

## Findings

No blocking findings in the code.

## Checks run in this stage

- `bash scripts/test.sh` run in this stage on HEAD `3776171`: typecheck passed; vitest reported 17 test files and 192 tests, all passed, with no failures.
- The workflow's recorded run (`test-result.json`, exit 0, `test-output.txt`) reported 14 files and 139 tests. The difference is explained: the three extra files, `test/health.test.ts`, `test/products-search.test.ts` and `test/orders-csv.test.ts`, were added to `main` by commits `c29a21c` (#21) and `d99e84f` (#23), which reached this branch through the merge `3776171`. So the recorded run predates the merge; this stage's run covers HEAD. The git status shows no untracked files, so the tested tree and the reviewed diff are the same tree.
- `npm run build` run in this stage: `tsc -p tsconfig.build.json` completed with no errors.
- Pull request template: none in `.github/`, `docs/` or the repository root, in any letter case, so there is no `## Project template` section in `pr.md`.
