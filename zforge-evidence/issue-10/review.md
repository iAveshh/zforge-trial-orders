# Review: issue-10 (sort the order list)

Reviewed: `git diff origin/main...HEAD` against `zforge-evidence/issue-10/spec.md`, at HEAD `6851451`. Since the verify commit `60c4fd8`, only `d111279` changes `src` or `test` (it adds an assertion to `test/orders.test.ts`, no source file). The ai-fix commit `6851451` changes only `zforge-evidence/issue-10/cost.json` and `network.json`. The `/code-review` skill ran in review-only mode at level medium (no `--fix`, no `--comment`); its findings are below. The `/security-review` skill was denied in this run, so the security read is manual (see `security.md`).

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
| AC8 `/api/orders` unchanged | "keeps the API list as it was: the same fields, newest first" checks the field set, the newest-first order and the values `id`, `customerName`, `status`, `note` and `deliveryDate` of the three seeded orders (`d111279`). It does not check `customerId`, `createdAt` or `placedAt`, and no pre-change response was recorded, so the response is not compared byte for byte. The API handler (`src/orders/routes.ts`, its own route entry) is outside the changed hunks; `src/app.ts` passes the query to every route and the API route ignores it. | not verified |
| AC9 ties newest first | `test/sort.test.ts` tie cases for customer, total and date | met |

AC8 is "not verified" here, although the AI reviewer marked it "met" in round 1: the spec asks for the same JSON as before, and no pre-change response exists to compare against. The AI reviewer compared the shape and the code only, and this review does the same.

## Correctness

- `parseSort` returns `date` for a missing, empty, unknown or repeated `sort`, as the spec requires.
- `sortOrders` copies its input and falls back to newest first on ties, so the order is stable for the same data.
- `listLinesOf` uses a parameterised `ANY($1::int[])`, returns no entry for an order with no lines, and returns an empty map for an empty id list (no query is run).
- `orderTotals` receives `{quantity, unitPriceCents, taxRate}`, the fields it reads; no field is missing.

Verified by reading `src/pricing/price.ts`: `lineNetCents`, `lineTaxCents` and `orderTotals` read only `quantity`, `unitPriceCents` and `taxRate`, the three fields `listLinesOf` selects, so the list's totals equal the order page's (AC1).

## AI reviewer findings (`zforge-evidence/issue-10/ai-review.json`, round 1)

1. `f-1` (low, criterion 8): the API test checked only field names and order. Partly fixed by `d111279`, which asserts the values of `id`, `customerName`, `status`, `note` and `deliveryDate` for the three seeded orders. Still open: the test does not assert the whole object the reviewer suggested (`customerId`, `createdAt`, `placedAt` are not checked) and there is no pre-change response to compare with.
2. `d-1` (decision, open, for the human reviewer): should a cancelled order show its total in the Total column, or a dash? The change shows the total, as the order page does (spec open question 1). No answer is recorded.
3. `d-2` (decision, open, for the human reviewer): should the active sort column be marked on the page? Not requested; the change does not mark it (spec open question 2). No answer is recorded.

## Code quality

- No dead code, no unrelated changes, no dependency change.
- Nit (code-review, open, not fixed in this stage): `listLinesOf` in `src/orders/store.ts` builds each order's array by spreading the previous array (`[...(lines.get(id) ?? []), line]`), which is quadratic in the lines of one order. Orders have few lines, so the cost is negligible and there is no effect on behaviour.
- Evidence item, open and reported (not an integrity failure): the working-tree `zforge-evidence/issue-10/checkpoints.json` has four entries and no `pre-deploy` record, while `HEAD` (commit `60c4fd8`, the earlier verify run) has six, including two `pre-deploy` records. Findings:
  - `git status` listed the working copy as modified before any command ran in this stage, and the first read of the working copy in this stage showed four entries. So the difference existed when this stage began. I earlier misreported my first read as showing six entries; the six-entry output was from `git show HEAD:`.
  - The workflow runs `checkpoint drop --id pre-deploy` before the verify agent starts when the file exists (`.github/workflows/zforge.yml`, around line 1203). That is the likely cause: the working copy was already modified before any command ran here, and only the two `pre-deploy` entries are missing. I did not observe the drop run, so this is a likely cause, not a confirmed one.
  - This stage's `pre-deploy` record will be recorded after this review, and it replaces the dropped ones. The old records remain in `HEAD`'s history. The workflow commits the file later.
  - Nothing in `test/`, `scripts/` or `src/` writes this file. The file was not edited, checked out or restored by hand.
  - A human reviewer should know that `HEAD` and the working copy differ on this file, and that the working copy is the one the CLI reads.

## Findings

No blocking findings in the code. Open items for the human reviewer:

- AC8 (not verified; see f-1).
- Decision d-1: cancelled-order total in the Total column.
- Decision d-2: marking the active sort column.
- Nit: the quadratic array spread in `listLinesOf`.
- Evidence item: the working copy of `checkpoints.json` differs from `HEAD` (see above).

## Checks on the evidence and the repository

- Writers of `checkpoints.json`: `.zforge/zforge.mjs` and `.github/workflows/zforge.yml` (the workflow's verify step runs `checkpoint drop --id pre-deploy`); nothing in `test/`, `scripts/` or `src/`.
- History of `zforge-evidence/issue-10/checkpoints.json`: `689e648` (draft-spec), `25a12a3` (draft-plan), `60c4fd8` (verify). The `pre-deploy` records are in `60c4fd8`.
- Pull request template: none found in `.github/`, `docs/` or the repository root, in any letter case. So there is no `## Project template` section in `pr.md`.

Tests and build pass on the current tree: `bash scripts/test.sh` exit 0 (139 tests, 14 files) and `npm run build` exit 0, both run in this stage.
