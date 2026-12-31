# Review: the warehouse of an order over the API

## Result

All five acceptance criteria are met, and the tests show it. The call returns five fields: `id`, `name`, `city`, `phone` and `hours`. The spec names four. The five fields are the settled decision: iAveshh answered question `d-hours` on the pull request with a, which the question lists as "Accept five fields" (the option that keeps the five-key test). A point a person settled is not raised again, unless the code contradicts that person's words. The code matches the answer.

## Findings

No code finding is open. Two earlier findings are fixed: a test helper that was imported but never used, and a pull-request text that claimed a city filter this change does not add. The one decision, `d-hours`, is answered (a) and settled. The finding list in the AI review record still says "open"; the answer record marks it settled. Nothing needed a code change in this stage.

Difference from the plan, not from the spec: the plan said the test should check exactly four keys. The test checks five keys, because the settled answer includes `hours`. The test file was not edited in this stage.

## Acceptance criteria

- AC1: 200 with the warehouse fields. Met, with five fields as settled. Test "answers the warehouse of a placed order to an admin account, with exactly five keys".
- AC2: an unknown order gets the same 404 as `GET /api/orders/:id`. Test "answers an unknown order with the same error as GET /api/orders/:id".
- AC3: admin and staff accounts read the warehouse of a placed order. Test "answers a staff account the same warehouse for a placed order".
- AC4: a customer gets 403 `not_allowed`, also for its own order. Test "refuses a customer account with 403 not_allowed, also for its own order".
- AC5: the API document lists the call in the Orders table. Test "has an Orders row for the call that names its 404 and 403 answers".

An order not placed yet answers 404 `not_found` with `Warehouse not found`. This is the default of the spec question, which a person settled. The code does that.

## Changes merged in since the plan was drafted

- `docs/api.md`: the branch already contains everything main has (no commits on main are missing from this branch). The new row sits directly after `GET /api/orders/:id`, next to the warehouse rows from earlier changes. The two fit together. No clash.
- Opening hours (earlier change): the call carries `hours`, as every warehouse answer does. No clash.
- City filter on the warehouse list (earlier change): the new call does not use the list route. No clash.

## Code

- The change adds one route, one import and one doc row, plus the new test file. No unrelated file is changed, and there is no dead code.
- The route is not open to customers, so the router refuses a customer before the handler runs.
- Malformed ids are refused by the router before the handler runs, as for the other order routes.

## Tests

The tests and the build passed in the recorded run: 159 test files and 2037 tests, and the build printed no errors. A second run of the test command in this stage also passed 159 files and 2037 tests, with no failures. Its plain output does not print individual test names; the six tests of the new file are part of that passing count. The code was last changed before that run started, so the tests ran on the present code. zforge runs the tests again on the final code after this run.
