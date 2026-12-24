# Describe the order API errors in the docs

## Why

`docs/api.md` lists the API calls but not the errors they return, so readers have to read `src/` to learn the codes, statuses and calls.

## What changed

Planned: a new `## Errors` section in `docs/api.md` with the error body and a table of every error code the API can return, its HTTP status, when it happens and which calls return it. No code changes.

## How verified

Not built yet. Verify by checking each table row against the code that throws it, and by running `bash scripts/test.sh`.

## Risk and rollback

Documentation only. Rollback: revert the commit that changes `docs/api.md`.

## Out of scope

Changing the API, its status codes or its bodies; the HTML pages and form routes; the error handling in `src/`.
