# Review of issue-135

Reviewed the diff against origin/main after the latest merge of main: README.md, src/orders/delivery.ts, test/delivery.test.ts. No finding needs a code change; no open findings.

## Spec compliance

- AC1: a working day before 12:00 UTC gets two working days. Tested for Friday 10:00, 11:59:59 and 11:59:59.999.
- AC2: at or after 12:00 gets three. Tested for Friday 12:00 and 15:00.
- AC3: weekends get three. Tested for Saturday and Sunday, both sides of noon.
- AC4: `placeOrder` in src/orders/store.ts computes the date once, from the same `now` it stores as `placed_at`, and `checkMove` runs before it. The change has no migration, job or store edit, so stored dates are not rewritten. Checked by reading the code; no dedicated new test.
- AC5: README.md states the rule with the cut-off; a test asserts it.

## Correctness and quality

- The cut-off uses the UTC hour and weekday, so the server's time zone has no effect. The input date is copied, not mutated.
- The counting loop and the weekend check share `isWorkingDay`. No dead code, no unrelated changes.
- One existing assertion changes on purpose (Tuesday 00:00 UTC now gives 2026-03-05), as the spec says.
- Code from main that reads the delivery date (overdue mark, CSV, e-mail, pages) uses the stored value and does not clash.
- The ticket's example says Monday 9 March. The spec records the requester's decision that Tuesday 10 March is right.

## Tests

The recorded test result on disk shows two failures in test/shutdown.test.ts, a file this change does not touch, from before the latest merges of main. On the present code `bash scripts/test.sh` and `npm run build` both succeeded in this run.
