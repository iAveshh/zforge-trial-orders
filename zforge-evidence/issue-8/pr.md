# Refuse an order line with a quantity of zero or less

## Why

An order line accepted a quantity of zero or less, so a line of -5 lowered the order total. Quantity is now read with a minimum of 1 in the input layer, so the API and the order form both refuse such lines.

## What changed

- `src/orders/input.ts`: the quantity read in `readLine` now passes `min: 1` to `readWhole`, next to the existing `max: MAX_QUANTITY`. The API returns 400 `invalid_input` and the order form shows "Quantity must be at least 1".
- `test/orders.test.ts`: the refusal cases now include quantity 0 and -5 and check the `invalid_input` code and that no line is saved. The form refusal is one test per value (0 and -5). New tests cover a quantity of 1 through the API and through the order form.

## How verified

- `bash scripts/test.sh`, run by hand at 13:02 on the working tree that became commit `349c273` (the test refactor): typecheck, then `vitest run` with 11 files and 108 tests, all passed; the script also ran the invoice-service pytest suite, 20 passed. The harness printed no exit status for this run.
- `npm run build`, run by hand at 13:02 on the same tree: `tsc -p tsconfig.build.json` completed with no errors; no exit status was printed.
- The workflow's `test-result.json` and `test-output.txt` (12:53, before `349c273`) record exit code 0 for the code before the test refactor. The workflow reruns the tests after this run and overwrites both files.
- Code review: `review.md`. `/simplify` fixed one duplicated test assertion (commit `349c273`), and the suite and build were re-run after it. Three open nits, none a defect in this change, listed in `review.md` Findings: the order form's quantity input has no `min="1"` (`src/orders/pages.ts:71`, outside the change's file list, from `/code-review`); the two refusal test blocks could be merged (skipped, from `/simplify`); `docs/api.md` does not state the quantity rule (not required by the spec).
- Security: `security.md`, manual review. The `/security-review` skill was denied in this run, so that automated scan was not run.

Manual checks: none beyond the tests.

Not verified: the change was not run against a live database outside the test suite, and the app was not started (no services were started in this run), so the order form's error page (criterion 3) has no screenshot, no keyboard or accessibility check and no browser or device check. The page uses the existing `errorPage` layout and the change adds no new markup. The sandbox deploy has not run yet.

- AC1: `test/orders.test.ts` "refuses a quantity that is zero" - passed
- AC2: `test/orders.test.ts` "refuses a quantity that is minus five" - passed
- AC3: `test/orders.test.ts` "shows the reason when a quantity of 0 is typed into the form" and "shows the reason when a quantity of -5 is typed into the form" - passed
- AC4: `test/orders.test.ts` "adds a line with quantity 1 through the API" - passed
- AC5: `test/orders.test.ts` "adds a line with quantity 1 through the order form" - passed
- AC6: `test/orders.test.ts` "refuses a quantity that is a fraction", "refuses a quantity that is text", "refuses a quantity that is far too large", "refuses a quantity that is missing" - passed

## Risk and rollback

API contract change: `POST /api/orders/:id/lines` now answers 400 `invalid_input` for a quantity of 0 or less, where it used to answer 201 and save the line. A client that sends 0 to add no line will see this 400. `docs/api.md` does not state the quantity rule; it is incomplete, not wrong, and the spec does not require it. No migration and no feature flag. No logging or monitoring was added or changed. Seed data and test helpers use only positive quantities. Rollback is a revert of the one-line change in `src/orders/input.ts` and the added tests; no data is migrated.

## Out of scope

Lines that are already saved, the upper quantity limit, stock checks, pricing and the invoice service.

🤖 Generated with [Claude Code](https://claude.com/claude-code)
