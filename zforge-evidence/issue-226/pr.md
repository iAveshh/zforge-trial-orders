# Mark products that need a cold place

## Why

Some goods must stay cold, and the product list does not show which ones. Cold-room pickers need to see it.

## What changed

Planned: a product can be marked cold when it is added through the API. The products page shows "Cold" beside the name of a cold product. Every product answer includes the mark, including the barcode scan answer. The API documentation lists the new field. Existing products are not cold.

## How verified

Not built yet. The plan is to test the API default, true and false values, the refused non-boolean value, the list and scan answers, a migration test that products stored before the change read as not cold, and the page text for a cold product and a product that is not cold.

## Risk and rollback

The change adds one database column with a default of false. Rollback removes the code and drops the column in a later migration. The hand scanners are not part of this repository, so their display is not checked here.

## Out of scope

Changing the cold mark of an existing product, adding the mark to the products page form, temperature control and any cold-room workflow beyond the mark.
