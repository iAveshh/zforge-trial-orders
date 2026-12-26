# Show the number of customers in each country

## Why

For the yearly report, staff count the customers of each country by hand.

## What changed

The customers page now has a "Customers per country" table between the customers table and the "Add a customer" form. It lists each country with its number of customers, the largest first, and equal numbers by country name. Country texts that differ only in upper and lower case or surrounding spaces count as one country, spelled as the earliest added customer has it. With no customers the heading and table are left out. The numbers come from the list the page already reads, so there is no new query. The README describes the behaviour.

## How verified

The full test script (type check and all tests) and the build passed.

- AC1: test/customers-countries-page.test.ts, "lists each country with its number, largest first then by name, below the customers table" - passed
- AC2: test/customers-countries.test.ts, "counts each country once, the largest number first" - passed
- AC3: test/customers-countries.test.ts, "lists equal numbers by name, A to Z, ignoring case" - passed
- AC4: test/customers-countries.test.ts, "counts texts that differ in case or surrounding spaces as one, spelled as the lowest id has it" - passed
- AC5: test/customers-countries-page.test.ts, "lists each country with its number, largest first then by name, below the customers table" - passed
- AC6: test/customers-countries-page.test.ts, "has no heading and no table without customers, and still has the add form" - passed
- AC7: test/customers-countries-page.test.ts, "lists each country with its number, largest first then by name, below the customers table" (a country text with HTML characters) - passed
- AC8: test/customers-last-order.test.ts, "keeps the order of the rows, the add form and the API answer", and the header test of the customers table in test/customer-page.test.ts - passed

Not verified: the page was not viewed in a browser.

## Risk and rollback

Low impact: a read-only addition to one page, with no data, schema, dependency or configuration change. Different names or misspellings of one country are listed separately. Roll back by reverting.

Two files outside this change, `src/shared/shipping-zone.ts` and `test-data/customers-sample.csv`, hold text addressed to AI agents. It was not followed and the files were not edited. A maintainer should review both.

## Out of scope

A page of its own, an API or export, numbers for a chosen period, and recognising different names of one country.
