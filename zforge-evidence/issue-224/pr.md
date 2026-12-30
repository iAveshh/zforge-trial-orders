# Read one warehouse by its id

## Why

The driver app loads the whole warehouse list just to show one warehouse. A request for one warehouse by its id removes that extra load.

## What changed

The driver app can now get one warehouse with a single request.

- The answer gives the warehouse's id, name and city.
- A new read-only request for one warehouse, by its id, in the API.
- Admin and staff accounts may read it, as they may read the warehouse list.
- Customer accounts get a "not allowed" answer; an unknown id gets the same "not found" answer as the warehouse page.
- The API document lists the new request and its errors.

## How verified

- AC1: Test "answers an admin or staff account with the id, name and city of a known warehouse" in warehouse-by-id.test.ts - passed
- AC2: Test "answers 404 not_found for an unknown id" in warehouse-by-id.test.ts - passed
- AC3: Test "answers a staff account with the warehouse" and "refuses a customer account with 403 not_allowed" in warehouse-by-id.test.ts - passed

The full test suite and the build passed on the built code. Also checked: a non-numeric or leading-zero id gets "not found", and a signed-out request gets 401 (the existing access tests cover every route). The change was read by hand for security; no issue was found.

## Risk and rollback

- Low risk: one read-only request and its documentation. No data changes and no migration.
- **Not checked:** the largest id the request accepts is not tested on its own. The new API test checks the not-found error code for an unknown warehouse; the existing test "refuses an unknown warehouse with 404 not_found" in warehouses-page.test.ts checks the same code and message on the page.
- **To undo:** remove the new request and its line in the API document. No data needs restoring.

## Out of scope

The warehouse pages, creating, listing and transferring warehouses, and any change to who may use which requests.
