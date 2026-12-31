# Review: warehouse city and phone update

Result: one defect found and fixed. Nothing is open. The change meets the spec.

## Findings

- **Fixed: the update answer left out the opening hours.** Main added opening hours to every warehouse answer. The update still returned only id, name, city and phone, so it did not match the single-warehouse read. The test caught it. The update now returns the hours too, the test expectations were updated, and the fix is committed and pushed as `da64179`.
- **Open: none.**

## Spec check

Each acceptance criterion has a test in `test/warehouse-update.test.ts`: the admin change, the city and phone rules, the ignored name, the staff and customer refusals, and the 404 for an unknown or malformed id. The origin refusal for the new route is covered too.

## Existing test loosened

`test/staff-session.test.ts` was changed. Its two checks compare every route with a staff session and an admin session, and fail on any 403 that is not an admin-only call. The new `PUT /api/warehouses/:id` route is admin-only, so the change adds it to both exemptions, next to the existing admin-only calls. The admin-only rule for this route is checked in `test/warehouse-update.test.ts`. This is the only existing test this change loosens.

## Docs layout

- **Fixed:** the paragraph for the update sat between the POST paragraph and the POST example. It now sits below the example. No test text changed. Committed and pushed as `6641d52`.

## Behaviour change

A `PUT` to an unknown path with a foreign `Origin` now answers 403 `foreign_origin`, where it answered 404 before. `POST` paths already behave this way. The spec named this change.

## Plan differences

- The plan named four returned fields. Main now needs five, so the update returns `hours` as well. This follows the spec's rule that the answer has the same form as the single-warehouse read.
- The plan named `test/warehouse-by-id.test.ts` and `test/warehouses.test.ts` as changed on main. Main already holds their updated expectations, so this change leaves them as they are.

## Clashes with changes merged from main

- **Issue 236 (opening hours):** the update never writes `hours`, so the 236 rule that hours are not changed here holds. The update answer now carries `hours` as well.
- **Issue 237 (city filter):** the update trims the city through the shared input reader, and the city filter matches with the same trimming, so the two agree. The new route is on the single-warehouse path, so the list filter is not affected.
- **Docs:** the Warehouses section now has the 236 paragraph, the 237 paragraph and this change's paragraph. They do not contradict each other.
- **Migrations:** this change adds none, so migration 032 from 236 is unaffected.
- **Spec clash (not a code defect):** issue 236's spec says only three warehouse endpoints return a whole warehouse. This change makes `PUT /api/warehouses/:id` a fourth. That statement in the 236 spec no longer holds; the code follows the rule that the update answers in the read's form.

## Earlier AI review and end-to-end run

- The earlier AI review (round 2) found nothing open. Its one low finding, the missing test-change note in the description, is fixed. Its criterion notes describe the code before `da64179`, so the update answer shape it quotes is out of date. The fix is in `da64179`.
- The AI review flagged that a load check was needed for two admins writing one row. No burst was sent. The change is one single-row `UPDATE`, and the spec's risk section says the last write wins, so this is not an open defect. A load check was not run.
- The end-to-end run had no signed session, so its live checks were unsigned: health, a refused origin, and the sign-in gate. The signed criteria are covered by the tests above.

## Test results

The full suite passes on the final code (`6641d52`): 159 files and 2044 tests, including a new test that a staff session sending a body that is not JSON gets 400 `invalid_input`. The build passes on the final code. The AI review predates `da64179`, and the test results on disk predate this run; zforge runs the tests again after the run.

## Deploy record

The deploy record covers older code: it predates the merge from main and `da64179`, and so does not cover the final code of this verify run. The result files on disk predate this run; zforge runs the tests again after the run.
