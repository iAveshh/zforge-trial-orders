# Review: an admin can correct a warehouse's city and phone

Result: no open findings. The change meets all five acceptance criteria in the spec. I made no code changes in this run.

Files this change touches (from `zforge-work/changed-files.txt`): `docs/api.md`, `src/app.ts`, `src/http/router.ts`, `src/warehouses/routes.ts`, `src/warehouses/store.ts`, `test/staff-session.test.ts`, `test/warehouse-update.test.ts`. Everything else on the branch is the evidence folder for this change.

## Deploy

The earlier deploy record covers older code: it predates the merge of main's later work and the fix in `da64179`. This review covers the final code, and the pre-deploy record covers the same code.

## Spec check

- **AC1, admin change:** the PUT handler returns the updated warehouse. A test checks the answer and that it equals the GET answer.
- **AC2, same rules as POST:** the city and phone use the POST limits. Tests cover a blank city, a 101-character city, a 41-character phone and a numeric phone. Each refused request leaves the row unchanged.
- **AC3, name ignored:** the handler never reads `name`. A test sends a name and checks it stays `Main`.
- **AC4, staff and customer refused:** the admin check runs before the city and phone are checked, and the route has no customer flag. Tests check 403 `not_allowed` and an unchanged row.
- **AC5, unknown id:** a missing row throws 404 `not_found`. Tests cover `999999`, `abc` and a zero-prefixed id.

## Scope of AC4 and AC5

These two criteria are met for the inputs the tests use. Two cases follow the approved spec and are not misses:

- A staff account that sends a body that is not JSON gets 400 `invalid_input`, not 403. The body is read before the admin check.
- A staff account that names an unknown id gets 403 `not_allowed`, not 404. The admin check runs first.

## Differences from the plan

- **The answer has five fields.** The plan named four. Main added opening hours to the warehouse read, so the update returns `hours` too. The answer now matches `GET /api/warehouses/:id` exactly, as the spec requires.
- **Main's changes to the named files are on this branch.** `main` is an ancestor of the branch. `test/warehouse-by-id.test.ts` and `test/warehouses.test.ts` are unchanged here and pass.
- **`test/staff-session.test.ts` changed.** It skips the admin-only PUT call in its two staff comparisons, as the plan said. The rule for that call is tested in `test/warehouse-update.test.ts`.

## Clashes with merged changes

- **Opening hours:** the update never writes `hours`. It only returns them.
- **City filter:** the update trims the city with the shared `readText`. The city filter trims the same way, so the two agree.

## Earlier findings, already fixed

- The update answer lacked opening hours. Fixed in `da64179`.
- The update paragraph sat above the POST example in the docs. Fixed in `6641d52`.

## Open

- None.

## Not run

- **Load check:** the AI reviewer asked for a check of two admins writing one row at once. It was not run. The write is one UPDATE by primary key, so the last write wins, as the spec says.
- **Signed-in end-to-end run:** the end-to-end run had no signed session. The automated tests cover the signed-in rules.

## Tests

- The results on disk (`test-result.json`, `test-output.txt`) are from before this run. They show 159 files and 2044 tests passing, and the build passing.
- zforge runs the tests again on the final code after this run. It holds the change if they fail.
