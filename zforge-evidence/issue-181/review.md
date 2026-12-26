# Review of issue-181

Reviewed the diff against the base branch (source, tests, docs, README) against the spec and the plan, after the default branch was merged in.

## Spec compliance
Each acceptance criterion is met and has a test in `test/order-note.test.ts`:
- AC1: form on the draft page, saves and redirects.
- AC2: API route trims, saves and answers the order.
- AC3: 409 `not_draft` for placed, shipped and cancelled orders, both routes, admin and staff.
- AC4: no form on non-draft orders or in the customer view.
- AC5: empty or blank note removes it.
- AC6: 400 `invalid_input` for missing, non-text, too long and NUL; nothing changes.
- AC7: 500 characters with a CRLF accepted and stored with LF.
- AC8: customer 403 on both routes; unknown order 404.

## Correctness and quality
- The store function locks the order row before checking the status, the same pattern as adding a line.
- The textarea value has no surrounding whitespace and is escaped by the `html` template.
- No dead code and no unrelated changes. No migration.
- Docs: the endpoint and error rows are updated.

## Merge with the other changes of this turn
- issue-182 (remove a line from a draft) touches the same files. Its function, route and input names differ from those of this change. Both lock the order row and refuse with `not_draft`. The conflict resolution keeps both store functions, both input readers in the route imports and both calls in the API tables; the `not_draft` meaning now covers lines added or removed and the note. On the draft page the Remove column sits in the line table and the note form is separate. No rule of one spec contradicts the other.
- issue-187 (weights in kilograms) changes the products page only; no overlap.

## Findings
1. Missing space in the `readLine` declaration in `src/orders/input.ts`. Fixed and committed.
2. Some test names in `test/order-note.test.ts` contained real line breaks from escape sequences. Renamed; fixed and committed.

No open findings.

## Verification
`bash scripts/test.sh` and `npm run build` passed on the merged code in this verification.
