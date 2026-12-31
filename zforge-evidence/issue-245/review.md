# Review

The change is ready. Every acceptance criterion has a passing test, and nothing was found that needs a fix.

## Spec compliance

- A staff or admin account gets the shipped-order count of one warehouse with one request. Met, and tested.
- Drafts, placed orders and cancelled orders are not counted. Met, and tested with all three present.
- A warehouse with no orders shows 0. Met, and tested.
- An unknown warehouse answers "not found", as the existing warehouse read does. Met, and tested.
- A customer account is refused and a signed-out caller is refused. Met, and tested.

## Code quality

- The count is read with a bound value, not text put together from input.
- No existing answer changes. No warehouse, order or customer answer gains a field.
- The API reference lists the new call beside the existing warehouse read, and the error table names it.
- No unrelated change and no dead code.

## Findings

1. Not fixed, left open: a malformed warehouse id (for example `abc`) is not tested on the new call. The router accepts only a positive whole number as an id (`src/http/router.ts`, line 59). Any other id gets the generic "not found" answer, as the existing warehouse read does today. Nothing in the change depends on it, so it is not a defect.

No other findings.
