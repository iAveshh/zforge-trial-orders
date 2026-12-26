# Deliver faster when the order comes in the morning

## Why

The carrier now comes twice a day, so a morning order can leave the same day and arrive a day earlier.

## What changed

An order placed on a working day (Monday to Friday, UTC) before 12:00 UTC now gets the second working day after that day. All other orders, including weekend orders and orders placed at exactly 12:00, get the third, as before. Orders already placed keep their date. The delivery rule in the README is updated.

## How verified

The test command and the build passed on the code after the latest merge of the default branch; the tests cover both sides of the cut-off, weekends and the year end. The diff was also read for correctness and security. No manual run of the application was done in this verification.

- AC1: test/delivery.test.ts, describe "delivery date": "Friday morning gives Tuesday", "the last second before noon" and "the last millisecond before noon" - passed
- AC2: test/delivery.test.ts, describe "delivery date": "noon is not before noon" and "Friday afternoon gives Wednesday" - passed
- AC3: test/delivery.test.ts, describe "delivery date": "Saturday morning still gets three days" and the other Saturday and Sunday cases - passed
- AC4: manual check by reading the code and the diff: the date is computed only when the order is placed, and there is no migration or job; no dedicated new test - passed
- AC5: test/delivery.test.ts "is stated in the README with its cut-off" - passed

## Risk and rollback

Please check this decision: an order placed on Friday 6 March 2026 at 10:00 UTC is delivered on Tuesday 10 March. The ticket's example says Monday 9 March; the requester decided that the written rule is right.

Drafts created before the deploy and placed after it follow the new rule. The cut-off is in UTC, so in local time it moves with daylight saving. Rollback is a revert; orders placed in the meantime keep their date.

## Out of scope

Public holidays, and a setting for the cut-off time or the number of days.
