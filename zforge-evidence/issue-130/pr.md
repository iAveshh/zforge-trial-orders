# Reserve stock when an order is placed

## Why

Placing an order held no stock, so two orders could be promised the same pieces and the shortage showed only at shipping.

## What changed

- A placed order now holds the pieces of its lines in the warehouse it ships from, until it is cancelled or shipped. The reserved pieces are computed from the orders; there is no schema change.
- Placing is refused with `not_enough_stock`, and the order stays a draft, when a product's need is above what is available or no single warehouse has enough free stock for the whole order. The fallback to the first warehouse by name is gone.
- Transfers move free pieces only, from the API and from the warehouse page form.
- The products API and page show `available`, which can be negative. The answers for adding a product and for finding one by barcode carry it too. The product list adds up the placed lines once for all products.
- Placing and transfers lock the product rows before the stock rows, so that concurrent requests take turns.
- README and the API document describe the new behaviour. Existing tests that placed orders beyond stock were changed on purpose.

## How verified

The type check, all tests including the invoice service tests, and the build passed on the code with the base branch merged in. The diff was read for spec compliance, correctness and security.

- AC1: test/reservation.test.ts, "subtracts the lines of placed orders only, in the API and on the page" - passed
- AC2: test/reservation.test.ts, "subtracts the lines of placed orders only, in the API and on the page" and "accepts a count below the reserved pieces and shows a negative number" - passed
- AC3: test/reservation.test.ts, "refuses a need above what is available, lines of one product added up" - passed
- AC4: test/reservation.test.ts, "refuses a product that no single warehouse covers, though the total does" and "refuses an order that no warehouse covers as a whole" - passed
- AC5: test/reservation.test.ts, "chooses the first warehouse by name whose free stock covers the order" - passed
- AC6: test/reservation.test.ts, "places only one of two orders for the last pieces at the same moment" - passed
- AC7: test/reservation.test.ts, "frees the pieces of a cancelled order for another one" - passed
- AC8: test/reservation.test.ts, "lets shipping lower the stock of the warehouse and leave available as it was" - passed
- AC9: test/reservation.test.ts, "refuses more than the free pieces and changes nothing" - passed
- AC10: test/reservation.test.ts, "accepts a count below the reserved pieces and shows a negative number" - passed
- AC11: test/reservation.test.ts, "counts a shortfall in one warehouse against what the others have free" - passed

Not verified: the speed of the product queries on a large order history was not measured. No test in the repository runs the warehouse page's transfer form against reserved pieces or scans a product that has reserved pieces; the live run of the AI review tried both.

## Risk and rollback

- Some orders that were accepted before are now refused, also when the stock is split over warehouses; a transfer of free pieces solves that case.
- Orders already placed count at once. Where they need more than the stock, `available` is negative and new orders for those products are refused.
- There is no index on the product of an order line, so the product list, the barcode scan, the staff order pages and the price list page may slow as the order history grows.
- Rollback: revert the code. No data or schema change.

## Out of scope

Reserving for drafts, splitting an order over warehouses, and changes to the low-stock mark, the stock report, the overview count, the per-warehouse stock API and the warehouse pages.
