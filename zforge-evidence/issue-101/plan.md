# Plan: move the order totals to src/pricing/totals.ts (issue-101, PR 110)

Tier: medium. Spec: `zforge-evidence/issue-101/spec.md` (approved as it stands).

Each task keeps the tree green when it is committed. Task 1 is the red step of the test-first cycle; its change is committed together with task 2, so no commit is ever red.

Project commands used (from `zforge.yaml`): `bash scripts/test.sh` (test command), `npm run build` (build command). Test runs need the database variables the tests already read from the environment (`ZFORGE_DB_HOST`, `ZFORGE_DB_PORT`, `ZFORGE_DB_URL`); do not set or hard-code them.

## Task 1: move the totals tests first (red)

Covers AC 2 and AC 4 (moved tests run from `test/totals.test.ts`).

Files:
- Create `test/totals.test.ts`.
- Edit `test/price.test.ts`.

Steps:
1. Create `test/totals.test.ts` with:
   - imports: `readFileSync` from `node:fs`; `describe, expect, it` from `vitest`; `lineNetCents, lineTaxCents, orderTotals` from `../src/pricing/totals.js`;
   - the same `Case` interface and the same `shared` loading of `../test-data/pricing-cases.json` as in `test/price.test.ts` (lines 5 to 13);
   - a `describe('totals', ...)` block with the test `computes one line` (`test/price.test.ts` lines 21 to 25) and the `it.each(shared.cases)('$name', ...)` block (lines 27 to 36), copied unchanged.
2. Edit `test/price.test.ts` so it becomes exactly:
   - imports: `readFileSync` from `node:fs`; `describe, expect, it` from `vitest`; `SHIPPING_CENTS` from `../src/pricing/price.js` (no other names);
   - `const shared: { shipping_cents: number } = JSON.parse(readFileSync(new URL('../test-data/pricing-cases.json', import.meta.url), 'utf8'));` (the `Case` interface is removed; the file's `cases` are not read here);
   - one `describe('pricing', ...)` block with only the test `charges flat shipping of 7.50` (lines 16 to 19 of the current file, unchanged).
   - The tests `computes one line` and the `it.each(shared.cases)` block are removed here; they now live in `test/totals.test.ts`.
3. Do not add `test/totals.test.ts` to the `STAFF_FILES` list in `vitest.config.ts`. It is a pure unit test that runs in the admin project through `test/**/*.test.ts`; `vitest.config.ts` is protected and must not change.
4. Run `bash scripts/test.sh`. Expected result: the run FAILS only in `test/totals.test.ts`, because `../src/pricing/totals.js` does not exist yet (module not found). All other tests pass. Do not commit yet.

## Task 2: move the code (green), then commit

Covers AC 1, AC 2, AC 3, AC 5.

Files:
- Create `src/pricing/totals.ts`.
- Replace the contents of `src/pricing/price.ts`.
- Update the imports in these files (exact lines from the importer search):
  - `src/invoices/pages.ts` line 3: `lineNetCents` from `../pricing/totals.js`.
  - `src/invoices/service.ts` line 2: `type Totals` from `../pricing/totals.js`.
  - `src/invoices/store.ts` line 8: `orderTotals` and `type Totals` from `../pricing/totals.js`; `SHIPPING_CENTS` stays on `../pricing/price.js` (split into two import lines).
  - `src/orders/pages.ts` line 4: `type Totals` from `../pricing/totals.js`.
  - `src/orders/routes.ts` line 6: `orderTotals` from `../pricing/totals.js`.
  - `src/orders/sort.ts` line 1: `type Totals` from `../pricing/totals.js`.
  - `src/orders/store.ts` line 5: `orderTotals` and `type PricedLine` from `../pricing/totals.js`.
  - `src/returns/print.ts` line 8: `lineNetCents`, `lineTaxCents`, `type Totals` from `../pricing/totals.js`.
  - `src/returns/refund.ts` line 2: `lineNetCents`, `lineTaxCents` from `../pricing/totals.js`.
  - `test/orders-csv.test.ts` line 5: `orderTotals` from `../src/pricing/totals.js`.

Steps:
1. Create `src/pricing/totals.ts`, moving verbatim from `src/pricing/price.ts`:
   - the header comment about money being whole cents and tax being basis points (line 1);
   - `export interface PricedLine` and `export interface Totals` (lines 6 to 16);
   - `export function lineNetCents`, `export function lineTaxCents`, `export function orderTotals` (lines 18 to 34), bodies unchanged.
   - Add one import: `import { SHIPPING_CENTS } from './price.js';`, because `orderTotals` adds the shipping price.
2. Replace the contents of `src/pricing/price.ts` with only the shipping constant and its doc comment (`/** Flat shipping for each order, without tax. */` and `export const SHIPPING_CENTS = 750;`). It imports nothing from `totals.ts`. No re-export.
3. Update the importers listed above, one import line each, keeping the `.js` suffix. Before editing, repeat the search for `pricing/price` across `src/`, `test/` and `scripts/`, and use its results (not this list) if they differ; report any difference in a PR comment.
4. Run `bash scripts/test.sh`. Expected result: all tests pass, including `test/totals.test.ts` and `test/price.test.ts`, with no expected value changed.
5. Run `npm run build`. Expected result: passes (the type check covers every importer).
6. Commit both tasks together with the message `Move order totals to src/pricing/totals.ts`. Do not push: the build stage pushes the PR branch. Do not edit `.claude/**`, `.zforge/**`, `zforge.yaml` or `.github/workflows/**`.

## Task 3: check the result (no new code)

Covers AC 1, AC 3, AC 6.

1. Read `src/pricing/price.ts` and confirm it has one export, `SHIPPING_CENTS`, and no functions or interfaces.
2. Read `src/pricing/totals.ts` and confirm it exports `lineNetCents`, `lineTaxCents`, `orderTotals`, `PricedLine`, `Totals`, and that its function bodies match the original lines 18 to 34 of `src/pricing/price.ts` in the git history.
3. Search `src/`, `test/` and `scripts/` for `pricing/price` and confirm each hit imports only `SHIPPING_CENTS` from `price.js`.
4. Run `bash scripts/test.sh` and `npm run build` again. Expected result: both pass. If either fails, fix within Task 2's files and re-run both.

## Notes for the verifier

- The pages, CSV export, invoices, returns and refunds show the same values because the code is moved verbatim (AC 6); the existing tests cover them and must pass unchanged.
- No change to `src/returns/refund.ts` logic; only its import path changes.
- No database, route, page or schema changes.
