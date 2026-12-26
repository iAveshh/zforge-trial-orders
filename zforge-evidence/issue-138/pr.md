# Refuse a quantity below one in the order form's field

## Why
A requester reported entering -3 pieces on an order and seeing the sum go down. The server already refuses this in the API and the form, but the form's Quantity field itself still accepts it until the form is sent.

## What changed
Planned: the Quantity field of the "Add a line" form gets a minimum of 1, so the browser refuses a lower value at the field. Tests are added for -3 through the API and the form, and for the field's minimum. The server rule stays as it is.

## How verified
Not built yet. Plan: run the test script and the build, and check in the running application that the browser does not send the form with -3 or 0. The existing tests pass on the branch before any change.

## Risk and rollback
Very low: one attribute on one form field, plus tests. Revert the commit to roll back; no data changes. The reported behaviour was not reproduced from the current code.

## Out of scope
Changing old orders, the upper limit, the rules for returns, stock and transfers, and a database constraint.
