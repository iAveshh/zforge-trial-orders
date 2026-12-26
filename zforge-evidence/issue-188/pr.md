# Show the number of products

## Why
The products page does not say how many products there are.

## What changed
Planned: a sentence above the products table, such as "6 products", or "2 of 6 products" when a search is active.

## How verified
Not built yet. Plan: page tests for the sentence with and without a search, for one and no products and for a search with no match, then the project test command and build.

## Risk and rollback
Low: a read-only addition to one page. Revert the change to roll back.

## Out of scope
The overview page, the JSON API and counts on other pages.
