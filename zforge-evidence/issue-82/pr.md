# Explain the warehouses page in one sentence

## Why

New colleagues do not know that a click on a name on the warehouses page opens the stock of that warehouse. The page gives no hint of it, so the page now says so in one sentence.

## What changed

The warehouses page (`/warehouses`) shows one sentence, `Click a name to see the stock of a warehouse.`, between its heading and its table. The sentence is static text. The table, its headers, its links, the add-warehouse form and the shared page layout are unchanged. No other page, route, data, schema or dependency changed.

## How verified

- Ran `bash scripts/test.sh` (type check, then the full test suite) and `npm run build` in the verify run; the workflow recorded exit code 0 for both. The suite passed in full, including the new test and the existing warehouses overview tests, which are unchanged.
- Read the diff against the base branch (`origin/main`): one `<p>` in `src/warehouses/pages.ts` and one test in `test/warehouses-page.test.ts`.
- Security review by reading the diff: no injection, authorization, secret, dependency or deserialization change. The sentence is a fixed string.
- Reviewer subagent checkpoint `pre-done`: APPROVE.

Acceptance criteria:
- AC1: `test/warehouses-page.test.ts`, "says in one sentence between the heading and the table that a click on a name shows the stock (AC1 to AC4)", `toContain` check on `/warehouses` - passed
- AC2: same test, index checks that the sentence falls after `<h1>Warehouses</h1>` and before `<div class="table">` - passed
- AC3: same test, header cells are `Name` and `City` and each listed warehouse name links to `/warehouses/<id>` - passed
- AC4: same test, the sentence is absent from `/products` and `/warehouses/<id>` - passed
- AC5: `bash scripts/test.sh` and `npm run build` both exited 0 (workflow record) - passed

Not verified:
- No visual check in a browser; the placement was checked in the HTML only.
- No separate lint or format run in the verify step.

## Risk and rollback

Low risk: one static text element on one page, with no data, schema, route or permission change. Rollback is a revert of the commit that adds the sentence.

## Out of scope

Other pages, the warehouse list and its columns, the add-warehouse form, the links, and the warehouse stock page itself.
