# Review: issue-10 (sort the order list)

Reviewed: `git diff origin/main...HEAD` (src and test files, the list in `zforge-work/changed-files.txt`) against `zforge-evidence/issue-10/spec.md`. The harness's `/code-review`, `/simplify` and `/security-review` skills were not run: the Skill tool was denied in this session, so this is a manual review by reading the diff.

## Spec compliance

| Criterion | Evidence | Result |
| --- | --- | --- |
| AC1 Total column equals the order page total | `test/orders.test.ts` "shows in the Total column the total of the order page"; both paths call `orderTotals` on the same line fields | met |
| AC2 `sort=customer` A to Z, case-insensitive | `test/orders.test.ts` "sorts by customer name, ignoring case"; `test/sort.test.ts` | met |
| AC3 `sort=total` highest first | `test/orders.test.ts` "sorts by total, highest first" | met |
| AC4 `sort=date` newest first | `test/orders.test.ts` "sorts by date, newest first" | met |
| AC5 no sort is newest first | `test/orders.test.ts` "lists newest first with no sort, an empty, an unknown or a repeated sort" | met |
| AC6 empty or unknown value is 200 and newest first | same test as AC5 | met |
| AC7 column titles are links | `test/orders.test.ts` "shows the total column and a sort link for each column of the order list" | met |
| AC8 `/api/orders` unchanged | "keeps the API list as it was" checks the field set and the newest-first order only. No pre-change response was recorded, so the response was not compared with it. The API handler (`src/orders/routes.ts:52`) is outside the changed lines; `src/app.ts` passes the query to every route and the API route ignores it. | not verified |
| AC9 ties newest first | `test/sort.test.ts` tie cases for customer, total and date | met |

## Correctness

- `parseSort` returns `date` for a missing, empty, unknown or repeated `sort`, as the spec requires.
- `sortOrders` copies its input and falls back to newest first on ties, so the order is stable for the same data.
- `listLinesOf` uses a parameterised `ANY($1::int[])`, returns no entry for an order with no lines, and returns an empty map for an empty id list (no query is run).
- `orderTotals` receives `{quantity, unitPriceCents, taxRate}`, the fields it reads; no field is missing.

## Code quality

- No dead code, no unrelated changes, no dependency change.
- Nit (open, not fixed): `listLinesOf` builds each order's array by spreading the previous array (`[...(lines.get(id) ?? []), line]`), which is quadratic in the lines of one order. Orders have few lines, so the cost is negligible; left as is.

## Findings

1. Open, for the human reviewer: AC8 is not verified. The test "keeps the API list as it was" checks the field set and the newest-first order of `/api/orders`, not the response bytes, and no pre-change response was recorded. Static evidence makes this low risk: the API handler (`src/orders/routes.ts:52`) and `listOrders` are outside every changed hunk, and the only shared change is the `query` field on `Context`, which the API route ignores. Not a blocker for human review, but the reviewer should compare the API response with the pre-change one before merge.
2. Nit, open: the array spread in `listLinesOf` (see above). Not fixed; no effect on behaviour.

Verified by reading `src/pricing/price.ts`: `lineNetCents`, `lineTaxCents` and `orderTotals` read only `quantity`, `unitPriceCents` and `taxRate`, the three fields `listLinesOf` selects, so the list's totals equal the order page's (AC1).

No blocking findings. Tests and build pass (`test-result.json` exit 0).
