# Describe the order API errors in the docs (issue-12)

## Why

`docs/api.md` lists the API calls but not the errors they can return. Readers of the API have to read `src/` to learn the error codes, their HTTP status, when they happen and which call returns them.

## What changed

Planned: a new `## Errors` section in `docs/api.md`, after `## Invoices`. It shows the error body, then a table with each of the 17 error codes, its HTTP status, when it happens and the calls that return it. No other file changes, and no code under `src/` changes.

## How verified

Not built yet. The plan is to check each code, status and call in the table against the code that throws it, and to run `bash scripts/test.sh`.

## Risk and rollback

Documentation only. The table can drift from the code if a later change adds or renames a code. Rollback: revert the commit that changes `docs/api.md`.

## Out of scope

Changes to the API, its routes, bodies or status codes; the HTML pages and form routes; the error handling code in `src/`.
