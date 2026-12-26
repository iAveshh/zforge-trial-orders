# Review of issue-139

Reviewed the diff against the base branch: `src/orders/pages.ts`, `src/web/layout.ts`, `test/orders-csv.test.ts`, `test/orders-download-button.test.ts`, `test/orders-paging.test.ts`. Read the diff myself. The recorded test and build result shows exit 0.

## Acceptance criteria

- AC1 met: one link with the text "Download CSV" for admin, staff and customer (`orders-download-button.test.ts`).
- AC2 met: `a.button` has a border, padding and a background (same file).
- AC3 met: `access-pages.test.ts` asserts one form and one button on the customer's list.
- AC4 met: header and rows covered by `orders-csv.test.ts`; status by `orders-status-filter.test.ts`, search by `orders.test.ts`, page by `orders-paging.test.ts`.
- AC5 met: `access-ownership.test.ts`.
- AC6 met: `orders-csv.test.ts` asserts both header values.
- AC7 met: raw-bytes test in `orders-csv.test.ts`; the route and the CSV writer are not in the diff.

## Correctness and quality

- The `a.button` selector is more specific than the global `a` rule, so the text colour applies to visited links too. The browser's focus outline is not removed.
- The class is used once, no dead code, no unrelated change.
- API documentation needs no change: the route is unchanged.

## Findings

No finding in this change. Nothing open.

Notes, not blocking: the control is a link, so the space bar does not activate it (accepted in the spec). The look was not checked in a real browser.
