# Review of issue-134

Base: `main`, after the latest merge of the default branch. Read the diff of `src/` and `test/` against spec and plan. `/code-review` and `/simplify` were not used.

## Spec compliance

| AC | Code | Test | Result |
| --- | --- | --- | --- |
| 1 column `Last order` | `src/customers/routes.ts`, table header | `customer-page.test.ts` header test | met |
| 2 newest by creation time, id on ties, UTC day, link | `newestOrderByCustomer` in `src/orders/store.ts`, `day()` in routes | `customers-last-order.test.ts` | met |
| 3 `none` without link | routes, cell | "shows none, without a link" | met |
| 4 no order of another customer | map keyed by customer id | "never shows the order of another customer" | met |
| 5 draft and cancelled count | query has no status filter | "counts a draft/cancelled order" | met |
| 6 one query | `DISTINCT ON` over `orders` | query count test | met |
| 7 columns, row order, form, API unchanged | customer list query untouched | "keeps the order of the rows, the add form and the API answer"; existing page tests | met |
| 8 customer account refused | no access code changed | `access-customer.test.ts`, every read route not in the customer list | met |

## Findings

No defects found. No fix was needed and nothing is open as a defect.

Changes merged from the default branch since the build (invoices, payments, products, order reservation, transfers) were checked for clashes with this change by the diff file list and the tests: this change's source diff is still limited to `src/customers/routes.ts` and `src/orders/store.ts`, and no other code writes or reads the new column.

Notes (limits, not defects of this change):

- The two reads run in parallel without a shared snapshot. A customer or order added between them can show on the next load only.
- The query reads all orders once per page view, and the page is unpaged. Load time with about 10,000 customers was not measured.
- The page's layout was not checked visually in this review.
- The spec's three open questions have answers recorded in `ai-review-decisions.json`: every order status counts; no old order history is imported; paging is a separate ticket. All three match what is built.

## Tests

The recorded result in `test-result.json` shows exit code 1. Its one failure is `test/order-reference.test.ts`, a file added on the default branch and removed again by a revert that is now merged here. On the present code `bash scripts/test.sh` passed (type check, application tests, invoice service tests) and `npm run build` passed.
