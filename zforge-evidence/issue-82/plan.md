# Plan: explain the warehouses page in one sentence (issue-82)

Tier: low. Tasks: 3. Spec: `zforge-evidence/issue-82/spec.md`.

Project commands used by this plan: `bash scripts/test.sh` (stack.testCommand) and `npm run build` (stack.buildCommand). No other project command is used.

## Task 1: failing test for the sentence on /warehouses

Covers: AC1, AC2, AC3, AC4 (spec).

Files:
- Edit `test/warehouses-page.test.ts`, in the `describe('warehouses overview', ...)` block, after the test named `links to the warehouses from the navigation after the Products link on every page (AC10)`.

Steps:
1. Add this test (helpers `headerCells`, `listedWarehouses` and `mainId` already exist in the file):

   ```ts
   it('says in one sentence between the heading and the table that a click on a name shows the stock (AC1 to AC4)', async () => {
     const sentence = 'Click a name to see the stock of a warehouse.';
     const page = (await app.get('/warehouses')).text;
     expect(page).toContain(sentence);
     expect(page.indexOf('<h1>Warehouses</h1>')).toBeLessThan(page.indexOf(sentence));
     expect(page.indexOf(sentence)).toBeLessThan(page.indexOf('<div class="table">'));
     expect(headerCells(page)).toEqual(['Name', 'City']);
     for (const warehouse of listedWarehouses(page)) {
       expect(page).toContain(`<a href="/warehouses/${warehouse.id}">${warehouse.name}</a>`);
     }
     const main = await mainId(app);
     expect((await app.get('/products')).text).not.toContain(sentence);
     expect((await app.get(`/warehouses/${main}`)).text).not.toContain(sentence);
   });
   ```

2. Run `bash scripts/test.sh`. Expected result: the new test FAILS (the sentence is not on the page yet); every existing test in the file still passes.

Commit message: `Add a failing test for the sentence on the warehouses page (issue-82)`

## Task 2: add the sentence to the warehouses page

Covers: AC1, AC2, AC3, AC4 (spec).

Files:
- Edit `src/warehouses/pages.ts`, function `warehousesPage`.

Steps:
1. Insert one `<p>` as the first element of the content passed to `layout`, before the `<div class="table">` line:

   ```ts
   html`<p>Click a name to see the stock of a warehouse.</p>
       <div class="table">
   ```

   The rest of the markup (table, headers, links, add form) stays exactly as it is. `layout` in `src/web/layout.ts` renders `<h1>${title}</h1>` before the content, so the sentence falls between the heading and the table. No new route, store call, CSS or escaping is needed; the text is static.
2. Run `bash scripts/test.sh`. Expected result: all tests pass, including the test from Task 1 and the existing tests, unchanged.

Commit message: `Explain the warehouses page in one sentence (issue-82)`

## Task 3: build check

Covers: AC5 (spec).

Steps:
1. Run `npm run build`. Expected result: passes.

Commit: none (no file change; a failure would be fixed in Task 2's code and committed there).

## Coverage of the acceptance criteria

- AC1 (sentence appears as text on `/warehouses`): Task 1 step 1 (`toContain`), made to pass in Task 2.
- AC2 (after `<h1>Warehouses</h1>`, before `<div class="table">`): Task 1 step 1 (index checks), Task 2 step 1.
- AC3 (headers `Name`, `City`; names stay links to `/warehouses/<id>`): Task 1 step 1 (`headerCells`, link check), existing tests unchanged.
- AC4 (not on `/products` or `/warehouses/<id>`): Task 1 step 1.
- AC5 (`bash scripts/test.sh` passes and `npm run build` succeeds): Task 2 step 2, Task 3.

## Order and green tree

Task 1 leaves the tree with one failing test, which is the expected red step. Task 2 turns it green. Task 3 checks the build. Task 1 and Task 2 are committed together (one commit, message `Explain the warehouses page in one sentence (issue-82)`), so every commit leaves the tree green. The local-service variables (`ZFORGE_DB_HOST`, `ZFORGE_DB_PORT`, `ZFORGE_DB_URL`) are read from the environment by the test run; nothing here starts a service or hard-codes a value.

## Formatting

Not listed: zforge formats the change's files.
