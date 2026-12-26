# Review of issue-134

Base: `origin/main`. Read the diff of `src/` and `test/` against spec and plan. `/code-review` and `/simplify` were not used.

## Spec compliance

| AC | Code | Test | Result |
| --- | --- | --- | --- |
| 1 column `Last order` | `src/customers/routes.ts`, table header | `customer-page.test.ts` header test | met |
| 2 newest by creation time, id on ties, UTC day, link | `newestOrderByCustomer` in `src/orders/store.ts`, `day()` in routes | `customers-last-order.test.ts` | met |
| 3 `none` without link | routes, cell | "shows none, without a link" | met |
| 4 no order of another customer | map keyed by customer id | "never shows the order of another customer" | met |
| 5 draft and cancelled count | query has no status filter | "counts a draft/cancelled order" | met |
| 6 one query | `DISTINCT ON` over `orders` | query count test | met |
| 7 columns, row order, form, API unchanged | `listCustomers` untouched | "keeps the order of the rows, the add form and the API answer"; existing page tests | met |
| 8 customer account refused | no access code changed | `access-customer.test.ts`, every read route not in the customer list | met |

## Findings

No defects found. No fix was needed and nothing is open as a defect.

Notes (limits, not defects of this change, as the spec records them):

- The two reads run in parallel without a shared snapshot. A customer or order added between them can show on the next load only.
- The query reads all orders once per page view, and the page is unpaged. Load time with about 10,000 customers was not measured.
- The page was not looked at in a browser. On a narrow screen the table scrolls sideways; the new column's layout was not checked visually.
- The spec's open questions (draft and cancelled orders, order history of imported customers, paging) stay open for the approver.

## Tests

The recorded run of `bash scripts/test.sh && npm run build` has exit code 0.
