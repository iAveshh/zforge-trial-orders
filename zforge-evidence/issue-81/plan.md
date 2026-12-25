# Plan: say how many warehouses there are on the warehouses page (issue-81)

## Summary

Add one paragraph `<p class="count">N warehouses</p>` (or `<p class="count">1 warehouse</p>` for one, and `0 warehouses` for none) at the start of the content of `warehousesPage` in `src/warehouses/pages.ts`, so it sits between the `<h1>Warehouses</h1>` that `layout` renders and the `<div class="table">`. N is `warehouses.length`, the same list the table rows come from. Tests are written first in the overview section of `test/warehouses-page.test.ts`.

Tier: low. Tasks: 2. No post-plan checkpoint (low tier). No formatting step (zforge formats the change's files).

## Facts checked in the code

- `layout` (`src/web/layout.ts`) renders `<h1>${title}</h1>` inside `<main>`, then the content. A paragraph at the start of the `warehousesPage` content therefore lands after the heading and before the table.
- `warehousesPage` is called only from `GET /warehouses` with the full `listWarehouses(pool)` result.
- The existing helpers `listedWarehouses` and `bodyRows` read only inside `<tbody>`, so the new paragraph does not change their results. `headerCells` reads only `<thead>`.
- `startApp()` gives a fresh database with one warehouse, `Main` (the "without another warehouse" tests rely on this).

## Acceptance criteria mapping

- AC1 (paragraph exists once, after `<h1>Warehouses</h1>` and before `<div class="table">`, with the count of the table): Task 1 tests `shows the count paragraph once, between the heading and the table` and `the count equals the number of listed warehouses`.
- AC2 (one warehouse reads `1 warehouse`): Task 1 test `reads 1 warehouse with exactly one warehouse`.
- AC3 (no warehouses reads `0 warehouses`): Task 1 test `reads 0 warehouses with no warehouses`.
- AC4 (count equals the body rows of the table on the same page): Task 1 test `the count equals the number of listed warehouses`.
- AC5 (other pages, API and existing tests unchanged): Task 2 runs the full test suite; no existing test is edited.
- AC6 (count through the escaping template, no new form or link): Task 2 implementation uses the `html` template; the existing form and navigation tests stay in place and must still pass.

## Tasks

### Task 1: failing tests for the count paragraph

Files: `test/warehouses-page.test.ts` (only).

Steps:
1. In the `warehouses overview` section, add a test that reads the page of the shared app (it already holds `Main` and the warehouses added by earlier tests), finds the paragraph with the regex `/<p class="count">(\d+) warehouses?<\/p>/`, and checks:
   - exactly one `class="count"` occurs in the page;
   - the paragraph's index is after `<h1>Warehouses</h1>` and before `<div class="table">`;
   - the number equals `listedWarehouses(page).length` (AC1, AC4).
2. Add a new `describe('warehouses count with one warehouse', ...)` block with its own `startApp()` (fresh app, one warehouse) and `afterAll(() => app.stop())`. It asserts the page contains exactly `<p class="count">1 warehouse</p>` (AC2).
3. Add a test for zero warehouses (AC3). Preferred: call `warehousesPage([])` imported from `../src/warehouses/pages.js` and assert the returned HTML string contains `<p class="count">0 warehouses</p>`. Only if `layout` cannot run outside a request (it calls `currentViewer()`), use a fresh `startApp()` and `DELETE FROM warehouses` in that app's database, then request `/warehouses`. Use whichever works; both assert the exact text.
4. Run `bash scripts/test.sh`. Expected result: the new tests FAIL (no paragraph yet) and every existing test still passes. Do not commit at this point.

### Task 2: the count paragraph and a green tree

Files: `src/warehouses/pages.ts`.

Steps:
1. In `warehousesPage`, compute `const count = warehouses.length === 1 ? '1 warehouse' : \`${warehouses.length} warehouses\`;` and place `html\`<p class="count">${count}</p>\`` as the first element of the content, before `<div class="table">`. Nothing else in the function changes.
2. Run `bash scripts/test.sh`. Expected result: passes, including Task 1's tests and all existing tests (AC5).
3. Run `npm run build`. Expected result: passes.
4. Commit with the message `Show the warehouse count on the warehouses page (issue-81)`, then the workflow pushes the PR branch with `git push origin HEAD`.

## Risks

- A zero-warehouse test that deletes rows must not break foreign keys; the preferred `warehousesPage([])` call avoids touching the database.
- No other page, API route or schema changes.

## Out of scope

Other pages, the API, the warehouse detail page, sorting and validation (as in the ticket and spec).
