# Show how many pieces an invoice covers

## Why
Checking a parcel against its invoice meant adding up the quantities on the invoice page by hand.

## What changed
The invoice page now says how many pieces the invoice covers, on one line directly above its table of products: `12 pieces`, or `1 piece` for a sum of one. It is the sum of the quantities in that table. Staff and the customer who owns the invoice see the same line. Returned pieces are not subtracted and shipping does not count.

## How verified
`bash scripts/test.sh` and `npm run build` passed, including the new page tests and the existing tests. The code was reviewed against the spec and the plan, and a manual security review of the diff found nothing. The page was not looked at by hand in a browser.

- AC1: test/invoice-pieces.test.ts, "shows the sum of the quantities above the table (AC1)" - passed
- AC2: test/invoice-pieces.test.ts, "says 1 piece for a sum of one (AC2)" - passed
- AC3: test/invoice-pieces.test.ts, "shows the same line to the customer who owns the invoice (AC3)" - passed

## Risk and rollback
Low: a read-only addition to one page, with no data, schema or API change, and the same owner check as before. To roll back, revert the change.

## Out of scope
The printable invoice, the order page and the API.
