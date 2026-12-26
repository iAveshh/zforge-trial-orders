# Keep the chosen sort when filtering or searching the order list

## Why

The request asks for better work with orders but names no specific task. As a first, small step: on the order list, a chosen sort is lost when the user changes the status filter or searches by customer. This interpretation is for the requester to confirm.

## What changed

Planned: the status links and the customer search on the order list keep a valid chosen sort. The API, the CSV export, the database and access rules stay as they are.

## How verified

Not built yet. Plan: page and route tests for the status links and the search form with each sort key, with no or an invalid sort, with a search and for a customer account, then the full test script and the build.

## Risk and rollback

Low: a read-only change to one page. Roll back by reverting the commit.

## Out of scope

A redesign of the order pages, line totals, new sort keys or columns, and API changes.
