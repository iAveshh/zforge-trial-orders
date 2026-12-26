# Deliver faster when the order comes in the morning (issue-135)

## Why

The carrier now comes twice a day, so a morning order can leave the same day and arrive a day earlier.

## What changed

Planned: an order placed on a working day before 12:00 UTC gets the second working day after that day. All other orders get the third, as today. Orders already placed keep their date. The delivery rule in the README is updated.

## How verified

Not built yet. Plan: tests for both sides of the 12:00 UTC cut-off, weekends and the year end, then `bash scripts/test.sh` and `npm run build`.

## Risk and rollback

The requester decided that the written rule holds: an order placed on Friday 6 March 2026 at 10:00 UTC is delivered on Tuesday 10 March, not on the Monday shown in the ticket's example. Rollback is a revert; orders placed in the meantime keep their date.

## Out of scope

Public holidays, and a setting for the cut-off time.
