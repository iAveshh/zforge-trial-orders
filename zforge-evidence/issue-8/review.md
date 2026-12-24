# Review

Reviewed the change against `main` (`git diff main...HEAD`) for spec compliance, correctness and code quality. The change is one line in `src/orders/input.ts` (`min: 1` added to the quantity read in `readLine`) plus tests in `test/orders.test.ts`. The changed-file list (`zforge-work/changed-files.txt`) names only these two files.

## Spec compliance

- AC1 (quantity 0 through the API is refused with 400 `invalid_input`, no line saved): the `zero` case of the `refuses a quantity that is %s` test checks the status, the code and, through `expectNoProbeLine`, that the probe product is not on the order page.
- AC2 (quantity -5 through the API): the `minus five` case, same checks.
- AC3 (0 and -5 through the form show the reason): the `shows the reason when a quantity of %s is typed into the form` tests check status 400, the text "Quantity must be at least 1" and `expectNoProbeLine`.
- AC4 (quantity 1 through the API returns 201): `adds a line with quantity 1 through the API`.
- AC5 (quantity 1 through the form redirects to the order page): `adds a line with quantity 1 through the order form`, status 303 and the location.
- AC6 (upper bound, fraction, text and missing value still refused): the existing cases `a fraction`, `text`, `far too large`, `missing` still run and pass.

## Correctness

- `readWhole` (`src/http/input.ts`) checks the integer, then `max`, then `min`, and throws `invalid(...)` with "Quantity must be at least 1" (400 `invalid_input`). The form path uses `formWhole`, which yields NaN for non-numeric text, so the form gets the same checks.
- The "no line saved" assertion is not vacuous: the order page renders each line's name in `<td class="name">` (`src/orders/pages.ts:132`), and that name is the product's name, selected as `p.name` by the join in `listLines` (`src/orders/store.ts:52-54`). `GET /orders/:id` (`src/orders/routes.ts:65`) gets its lines from `getOrder`, which calls `listLines` (`src/orders/store.ts:72`). A saved probe line would therefore appear in that markup, and the negative assertion would fail.
- Seed and test helpers use only positive quantities: `src/seed.ts` lines use BOLT-M6 5, NUT-M6 5, BRK-90 40, MAN-EN 2 and TAPE-50 24, and `test/helpers/orders.ts` defaults to 1. The suite passes with this.

## Code quality: /simplify and /code-review

`/simplify` was run with four parallel cleanup agents (reuse, simplification, efficiency, altitude) over the diff.

- Fixed: the `not.toContain('<td class="name">Quantity probe</td>')` assertion was copy-pasted into two tests. It is now the helper `expectNoProbeLine` in `test/orders.test.ts`. Behaviour is unchanged. Committed as `349c273` ("Share the probe-line assertion in the quantity refusal tests (issue-8)"); `bash scripts/test.sh` (108 passed) and `npm run build` ran after the change and both passed. Pushed to `zforge/issue-8`.
- Skipped: the two refusal `it.each` blocks (API and form) share a shape. Merging them would hide the transport difference the spec asks to check, and the file's existing style keeps them separate.
- Reuse, efficiency and altitude agents: no findings. The check sits in `readLine` next to `productId`'s bounds, which is where other input rules live; `readWhole` stays generic.

`/code-review` (default, no comment or fix) returned one finding, a nit:

- Open (nit): `src/orders/pages.ts:71`, the order form's quantity input has no `min="1"`, so a user only learns the rule after submitting. Not changed: `src/orders/pages.ts` is outside the change's file list (`zforge-work/changed-files.txt`), so this change does not touch it. The server-side refusal is what the ticket asks for, and the form already shows the reason after submit. A follow-up can add the attribute.

The `/code-review` skill made no edits and found no correctness bugs.

## Findings

- Open (nit, `/code-review`): the order form's quantity input has no `min="1"` (`src/orders/pages.ts:71`). Outside `changed-files.txt`; the server-side refusal already covers it.
- Open (nit, `/simplify`): the two refusal `it.each` blocks (API and form) share a shape and could be merged. Skipped: merging would hide the transport difference the spec asks to check.
- Open (nit, spec and risk review): `docs/api.md` line 54 describes adding a line but does not state the quantity rule. Not changed: the spec does not require it, and the change does not touch `docs/`.
- Resolved: the copy-pasted probe assertion (`/simplify`), fixed in commit `349c273`.
