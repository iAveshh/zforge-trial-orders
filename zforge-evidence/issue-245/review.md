# Review

The change is ready. Every acceptance criterion has a test, and no finding needs a fix.

## Spec compliance

- A staff or admin account gets the shipped-order count of one warehouse with one request. Met, and tested.
- Drafts, placed orders and cancelled orders are not counted. Met, and tested with all three present.
- A warehouse with no orders shows 0. Met, and tested.
- An unknown warehouse answers "not found", as the existing warehouse read does. Met, and tested.
- A customer account is refused and a signed-out caller is refused. Met, and tested.

## Code quality

- The route and the count are read from the diff against the base branch (origin/main). The changes are the new route, one store function, the API reference rows and one test file.
- The name search that main added (#246) is kept in the branch. The branch's warehouse files differ from origin/main only by this change.
- The count takes the warehouse id as a bound value. No existing answer gains a field.
- No dead code and no unrelated change.

## Findings

1. Not fixed, left open: a malformed warehouse id (for example `abc`) is not tested on the new call. The router accepts only a positive whole number as an id, so any other id gets the generic "not found" answer, as the existing warehouse read does. Nothing in the change depends on it, so it is not a defect.

No other findings.
