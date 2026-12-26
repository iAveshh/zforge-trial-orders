# Import customers from a CSV list

## Why

New customers from the trade fair are typed in by hand, one at a time.

## What changed

Planned: a command, `node scripts/import-customers.mjs <file>`, that adds the customers of a list in the columns of the sample file. It skips rows the customer form would refuse and emails already known (upper and lower case ignored), prints the skipped line numbers with a reason, and reports how many were added and skipped. A README note says how to run it.

## How verified

Not built yet. Plan: tests of the import against a temporary database (sample file, second run, case of the email, quoting, refused files, two imports at once) and a test that builds into a temporary directory and runs the command, all through the project test script.

## Risk and rollback

The command writes customer data in one transaction and briefly holds back other customer writes. The sample file holds one address line with text addressed to AI agents; it is imported as plain text, so do not load the sample into a database with real customers. Rollback is a revert; customers already imported stay.

## Out of scope

A page or API route for the import, updating existing customers, and making email unique for the form and the API.
