# Review: read one warehouse over the API

## Result

The change does what the spec asks. One fix was needed and is committed. Nothing is left open.

## Findings

1. **Fixed: the answer had a field the tests did not expect.** The merged warehouse change (issue-222) added `phone`. The new route returns the stored warehouse row, so its answer now includes `phone`. Two tests and one line of the API reference listed only three fields. The tests failed on the current code. Fixed in commit `dad7a7f`. The tests now expect `phone`, and the reference lists it. All tests pass on the fixed code.

2. **The answer has a fourth field, `phone`, and that is deliberate.** The spec says the route returns the warehouse row as JSON. Its acceptance criterion 1 names three fields. The merged change put `phone` on that row, so the answer carries it. This matches `GET /api/warehouses`.

3. **Other tickets merged in (issue-222, issue-223, issue-226).**
   - No name or number clashes with this change. It adds no migration and writes no data.
   - Issues 222 and 223 both name migration 024. Main already uses 025 and 026, so that is settled.
   - Issue 226 reserves migration 030. This change does not use it.
   - No rules contradict each other. The new route has the same access rule as `GET /api/warehouses`.

## Checked against the spec

- AC1 (the fields, with `phone` as in finding 2): met, tested.
- AC2 (unknown id gets 404 `not_found`): met, tested. A malformed id gets the same answer.
- AC3 (admin and staff may read, customer gets 403 `not_allowed`): met, tested. Signed-out requests get 401.
