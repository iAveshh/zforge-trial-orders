# Order products by name

## Why

Customers on the phone name the product, not its code. Staff search a list sorted by code, so finding a product takes long.

## What changed

Planned: the products page and the product API list products by name, ignoring upper and lower case, then by code. A search keeps that order. Other product lists keep code order.

## How verified

Not built yet. The plan is to run the test script and the build, and to check the name order, the tie-break on equal names, the search order and that the other lists keep code order.

## Risk and rollback

Low risk. The change only alters the order of two product lists. Rollback is reverting the change in the product store and routes; no data or migration is involved.

## Out of scope

Other product lists, including the product picker on the new-order page, price lists and the reports. Product data, search rules and API fields do not change.
