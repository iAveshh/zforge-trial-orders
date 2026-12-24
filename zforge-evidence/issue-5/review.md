# Review

Diff reviewed: `origin/main...HEAD` plus the working tree for issue-5 (source and tests in `src/products/store.ts`, `src/products/routes.ts`, `src/web/overview.ts`, `test/low-stock.test.ts`). `scripts/start.sh` is not in this PR's diff: its commit `f169a9c` is already on `origin/main`.

## Tools run

- `/code-review` (medium, no `--fix`, no `--comment`): 2 findings. One (a `start.sh` scope finding) is void: that hunk is on `origin/main` and not in this PR. The other is the test-ordering nit below. No correctness bug in the feature code.
- `/simplify`: reviewed inline across reuse, simplification, efficiency and altitude (the diff is about 20 lines of source, so four agents were not launched). No change made: the TypeScript predicate and the SQL condition are duplicated by design (spec Design), the test's JS count is an independent check, and the extra count query is the one the spec planned.
- `/security-review`: denied by the run's permission mode ("don't ask" mode). The security check is the manual review in `security.md`.

## Spec compliance

- AC1 (at or below reorder level, reorder level above 0, marked on products page): met. `isLowStock` in `src/products/store.ts`, used in `src/products/routes.ts`; test "marks a product at or below its reorder level".
- AC2 (above reorder level not marked): met. Test "does not mark a product above its reorder level".
- AC3 (reorder level 0 never marked): met. Unit test "is never true for a reorder level of 0" and page test "never marks a product with a reorder level of 0".
- AC4 (overview shows count under the same rule): met. SQL condition in `src/web/overview.ts` matches the predicate; tests "shows the count that the API data gives" and "agrees with the number of marked rows on the products page".
- AC5 (stock or reorder level changes take effect without other steps): met for direct database updates. Test "follows changes in stock and reorder level without other steps". The order path that also changes stock is not covered by a test in this change.
- AC6 (JSON of `GET /api/products` unchanged): met. Test "keeps the product fields unchanged and adds no low-stock field".
- AC7 (tests and build pass): met. `test-result.json` exit 0 (`bash scripts/test.sh && npm run build`); `test-output.txt` shows 12 files and 112 vitest tests passed, and `npm run build` exit 0.

## Changed-file scope

`zforge-work/changed-files.txt` lists the four feature files only: `src/products/routes.ts`, `src/products/store.ts`, `src/web/overview.ts`, `test/low-stock.test.ts`. This matches the PR diff against `origin/main`.

## Findings

1. OPEN, high (from the AI-review e2e round 2, `ai-review.json`): "the app did not start". The round-2 log shows `Cannot find module .../review-app/dist/server.js` and the invoice-service line in the same log; the order of the two is not established. `origin/main`'s `scripts/start.sh` runs `npm run build` under `set -e` before it starts the invoice service, so the invoice line suggests that run got past the build. Two hypotheses remain, and neither can be checked from here (the review copy's files could not be read: permission denied): (a) the review copy ran a stale `start.sh` without the build line; (b) the build passed but left no `dist/server.js` in that copy. The cause is open. This PR does not touch `scripts/start.sh` or any build config. In this checkout `npm run build` does produce `dist/server.js`. `zforge.yaml` sets `aiReview.e2e.start` to `bash scripts/start.sh`, so the e2e uses that path. Because this finding is open, the AI-review gate will not go green on its own. Closing it needs an e2e run through `scripts/start.sh` from a fresh build, which verify cannot run. Nothing in this evidence claims that the app starts.
2. OPEN, nit: `test/low-stock.test.ts` appears to depend on state created by earlier tests in the same file (LOW-A to LOW-E). This is a `/code-review` inference from reading the file, not run: the allowed project commands cannot run a single test file. Fix if confirmed: create each test's fixtures inside that test or in a `beforeEach`. Not changed in this run, so the test output stays the one the workflow reruns.
3. Resolved (decision): AI-review decision `d-1` ("should the overview Low stock count link to a filtered list?") was answered by a person in the PR, "keep it as built, with the link to the products page. A filtered list is not part of this ticket." The overview link stays `/products`.

## Not verified

- Keyboard and screen-reader check of the marker: not done.
- Screenshots: `review-e2e.md` records none (`review-e2e-*.png` not written; the app did not start in that round). The e2e round checked AC1 to AC7 from code and tests only.
- The app starting through `scripts/start.sh`: not verified in this run (finding 1).
