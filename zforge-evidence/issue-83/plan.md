# Plan: say how many price lists there are (issue-83)

Spec: `zforge-evidence/issue-83/spec.md` (approved). Tier: medium. Tasks: 3.

Commands: tests `bash scripts/test.sh`; build `npm run build`; install `bash scripts/install.sh` (run once only if dependencies are missing). The tests read the local database variables from the environment; no step starts a service or hard-codes their values.

Coverage: criteria 1 and 3 (tasks 1, 2); criterion 2 (tasks 1, 2); criterion 4 (task 1); criterion 5 (task 2, by construction: the number is a plain integer through `html`, and the existing escape test in `test/price-list-pages.test.ts` covers the template escaping); criterion 6 (task 2 touches only the two files below).

## Task 1: failing tests for the count sentence

Files:
- Modify: `test/price-list-pages.test.ts`

Steps:
1. Add `describe('price list count', ...)` after the `price list page` block, on the shared app (no new app):
   - Create two lists with `createList('Count A')` and `createList('Count B')`. Read `const total = (await app.get('/api/price-lists')).json.priceLists.length`. Fetch `/price-lists`. Expect the text to contain `<p>${total} price lists</p>`, and `indexOf('<p>' + total + ' price lists</p>')` to be less than `indexOf('<table>')`. (Criteria 1, 4.)
   - Count rows: the number of `<tr>` in the `<tbody>` of the page equals `total`. Compute it with `response.text.split('<tbody>')[1].split('</tbody>')[0].split('<tr>').length - 1` and expect it to equal `total`. (Criterion 4.)
2. Add `describe('price list count with zero or one list', ...)` with two `it` cases. Each case starts its own app with `const own = await startApp()` and stops it in a `finally` with `await own.stop()`. `startApp()` creates its own database (`createTestDatabase()`), so no case depends on another's order:
   - Zero lists: fetch `/price-lists` on `own`. Expect the text to contain `<p>0 price lists</p>` and `There are no price lists yet.`, and not to contain `<table>`. Expect `(await own.get('/api/price-lists')).json.priceLists` to have length 0. (Criterion 3.)
   - One list: `await own.form('/price-lists', { name: 'Only One' })`. Fetch `/price-lists` on `own`. Expect the text to contain `<p>1 price list</p>` and not to contain `1 price lists`. Expect the API length to be 1 and the page to contain `<table>`. (Criteria 2, 4.)
   - Import `startApp` is already at the top of the file; no new import is needed.
3. Run `bash scripts/test.sh`. Expected: the new cases fail, because the sentence is not rendered yet (`<p>N price lists</p>` is absent); all existing cases still pass. Commit with message `Add tests for the price list count sentence (issue-83)`.

## Task 2: render the count sentence in the page

Files:
- Modify: `src/price-lists/pages.ts`

Steps:
1. In `priceListsPage`, directly after the page heading (which `layout` renders from the title `Price lists`) and before the empty-or-table branch, add one paragraph in the `html` template:
   `<p>${lists.length} price list${lists.length === 1 ? '' : 's'}</p>`
   The text goes through the `html` template, so it is escaped like the rest of the page.
2. Leave the existing `There are no price lists yet.` paragraph and the table branch unchanged.
3. Run `bash scripts/test.sh`. Expected: every test from task 1 passes and every existing test still passes. Commit with message `Show how many price lists there are on the price lists page (issue-83)`.

## Task 3: check the build

Files: none changed.

Steps:
1. Run `npm run build`. Expected: passes (exit 0, no type errors).
2. Run `bash scripts/test.sh`. Expected: passes.

If step 1 fails, the cause is in the code from task 2; fix it there and commit the fix with a message that names the build error. No other commit is planned for task 3.

## Notes for the build

- Changes are limited to `src/price-lists/pages.ts` and `test/price-list-pages.test.ts`. No schema, API, docs or configuration change (spec non-goals).
- Formatting: zforge formats the change's files; this plan lists no formatting step.
