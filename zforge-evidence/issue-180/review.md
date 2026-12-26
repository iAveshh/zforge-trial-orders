# Review (issue-180)

Reviewed the diff of src and test against origin/main, by reading it.

## Spec compliance

- AC1: met. `orderPage` prints a `Shipped` entry with `day(order.shipment.shippedAt)`, the UTC `YYYY-MM-DD` helper of the same file. The column is `timestamptz NOT NULL`, so a recorded shipment always has a date.
- AC2: met. The block is shared by the staff and customer views; a test covers the customer view.
- AC3: met. The entry is inside the `order.shipment &&` block; tests cover draft, placed, cancelled, and shipped without a shipment row.

## Correctness and quality

- One entry added to an existing block, reusing the existing helper. No dead code, no unrelated change, no new query, migration or API change.
- The tests fix the ship time near midnight UTC on another day than creation, so another date cannot pass.

## Findings

None.
