# Deliver faster when the order comes in the morning (issue-135, #135)

## Problem

The carrier now comes twice a day, so an order placed in the morning leaves the same day. The order desk still gives every order the third working day after it is placed, whatever the time.

**The ticket contradicts itself for morning orders.** Its rule says the second working day after the day of placing, which for Friday 6 March 2026 at 10:00 UTC is Tuesday 10 March. Its example says Monday 9 March, which is the first working day after. This spec follows the written rule (Tuesday 10 March). Please confirm before approving; see "Open questions".

## Goals

- The delivery date takes the time of day at which the order is placed into account.

## Non-goals

- Public holidays.
- Changing the delivery date of orders that are already placed.
- A setting for the cut-off time or for the number of days.

## Design

The change is in `deliveryDate(placedAt)` in `src/orders/delivery.ts`, the only place that computes the date.

- The order gets 2 working days when it is placed on a working day (Monday to Friday, in UTC) and its UTC time is before 12:00:00. Otherwise it gets 3, as today.
- Exactly 12:00:00 UTC is not "before 12:00" and gets 3. An order placed on a Saturday or Sunday gets 3 at any time.
- Working days are counted after the day of placing, as today.

`placeOrder` already passes the time it stores as `placed_at` and saves the result in `orders.delivery_date`. The date is never recomputed, so placed orders keep theirs. No migration and no API shape change. The order pages, CSV export and e-mail show the stored date and need no change.

The delivery rule in `README.md` is updated. Tests in `test/delivery.test.ts` cover the cut-off on both sides, weekends, a Friday, and the year end. The table of cases there uses 12:00 UTC and keeps its expected dates. One assertion in "uses the day in UTC" changes on purpose: an order placed on Tuesday 2026-03-03 at 00:00 UTC is a morning order, so it now gives 2026-03-05 instead of 2026-03-06.

## Alternatives

- Follow the example instead of the rule (morning orders get the next working day, Friday to Monday). Not chosen: it contradicts the rule stated first, and it would promise delivery a day earlier. A date that is too late does less harm than a promise the carrier cannot keep. It is a one-number change if the requester wants it.
- Cut-off in local time. Not chosen: the ticket says UTC.

## Acceptance criteria

1. An order placed on a working day (Monday to Friday, UTC) before 12:00:00 UTC has as delivery date the second working day after that day: placed Friday 2026-03-06 at 10:00 UTC gives 2026-03-10, and at 11:59:59 UTC gives 2026-03-10.
2. An order placed on a working day at or after 12:00:00 UTC has the third working day after that day: placed Friday 2026-03-06 at 12:00:00 UTC or 15:00 UTC gives 2026-03-11.
3. An order placed on a Saturday or Sunday (UTC), before or after 12:00, has the third working day after that day: placed Saturday 2026-03-07 at 10:00 UTC gives 2026-03-11.
4. An order that was already placed keeps its stored delivery date; no migration or job rewrites it.
5. `README.md` states the new delivery rule, including the 12:00 UTC cut-off.

## Risks and rollback

- If the example, not the rule, is what was meant, morning orders would be promised one day later than the carrier can do. This is settled at the spec gate.
- Orders placed after the change is deployed follow the new rule, including drafts created before it.
- The cut-off is in UTC, so in local time it moves with daylight saving.
- Rollback: revert the commit. Orders placed in the meantime keep the date they were given.

## Assumptions

- The written rule (criterion 1 of the ticket) is right and the morning example's date, Monday 9 March, is a mistake.
- Orders already placed means those with a stored delivery date.

## Open questions

- Should an order placed on Friday 6 March 2026 at 10:00 UTC be delivered on Tuesday 10 March (the rule, assumed here) or on Monday 9 March (the example)? If Monday, the rule becomes "the first working day after" for morning orders.
