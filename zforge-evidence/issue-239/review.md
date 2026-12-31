# Review

Read against the approved spec and plan, and the diff against the main branch. Scope: the `PUT` warehouse call, the origin check for `PUT`, the admin-only rule, the field limits, the API document and the new tests.

## Findings

No finding blocks the change.

## What was checked

- Every acceptance criterion (1 to 5) has a test in `test/warehouse-update.test.ts`, and each test checks the behaviour the criterion names.
- The admin check sits before the field rules and the lookup, as the spec orders them. A staff or customer account gets 403 `not_allowed` and no row changes.
- The city and phone limits are the ones `POST /api/warehouses` uses (100 and 40 characters). The name is never read, so it cannot change.
- The origin check now covers `PUT`. Existing routes are not affected, since none of them is a `PUT` route before this change.
- The staff-session test has two new exceptions for the admin-only `PUT`, each with a comment that says why: one in the check that a staff session gets the same answer as an admin, since staff get 403 by design, and one in the check of 401 and 403 answers. No other exception was added.
- The API document matches the code: the new call, its errors and the origin and body order.
- No protected file was changed (`zforge.yaml`, `.zforge/**`, `.claude/**`, `.github/**`, `AGENTS.md`, `CLAUDE.md`).
- No whole-answer test is broken: the answer has the same four fields the read already has.

## Open

Nothing open.
