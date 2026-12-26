# Show the number of customers in each country

## Why

For the yearly report, staff count the customers of each country by hand.

## What changed

Planned: the customers page gets a list below the customers table with each country and its number of customers, the largest first. Countries that differ only in upper and lower case are counted together.

## How verified

Not built yet. Plan: page tests for the numbers, the order, equal numbers, spelling variants, no customers and escaping, then the full test script and the build.

## Risk and rollback

Low impact: a read-only addition to one page, with no data change. Roll back by reverting.

## Out of scope

A page of its own, an API or export, and recognising different names of one country.
