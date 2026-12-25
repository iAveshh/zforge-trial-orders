# Save the discount code of an order

## Why

Customers give the order desk a discount code from a flyer, and the desk writes it on paper. The code is not kept in the system, so it cannot be looked up later.

## What changed

Planned, not built yet: an additive nullable column on orders, an optional discount code of at most 20 characters on the new-order form and `POST /api/orders`, the code returned in the order API and shown on the order page. Orders created before the change have no code. No price effect, and no list or CSV output change.

## How verified

Not built yet. The plan is to test the create paths (with a code, empty, whitespace-only, too long), the API read-back, the order page for staff and for the owning customer, and that the order total does not change.

## Risk and rollback

Additive nullable column with no backfill. Rollback is a new migration that drops the column; nothing else reads it.

## Out of scope

Changing the price, counting or reporting codes, validating codes against a list, and editing a code after the order is created.
