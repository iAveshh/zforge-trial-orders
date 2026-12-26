# Review of issue-134

Base: `main`, after the latest merge of the default branch. Read the diff of `src/` and `test/` against the spec. `/code-review` and `/simplify` were not used.

## Spec compliance

| AC | Code | Test | Result |
| --- | --- | --- | --- |
| 1 column `Last order` | `src/customers/routes.ts`, table header | `customer-page.test.ts` header test | met |
| 2 newest by creation time, id on ties, UTC day, link | `newestOrderByCustomer` in `src/orders/store.ts`, `day()` in routes | `customers-last-order.test.ts` | met |
| 3 `none` without link | routes, cell | "shows none, without a link" | met |
| 4 no order of another customer | map keyed by customer id | "never shows the order of another customer" | met |
| 5 draft and cancelled count | query has no status filter | "counts a draft/cancelled order" | met |
| 6 one query | `DISTINCT ON` over `orders` | query count test | met |
| 7 columns, row order, form, API unchanged | customer list query untouched by this change | "keeps the order of the rows, the add form and the API answer"; existing page tests | met |
| 8 customer account refused | no access code changed | `access-customer.test.ts`, every read route not in the customer list | met |

## Findings

No defects found. No fix was needed and nothing is open as a defect.

The latest merge of the default branch brought the delivery zone on the order page (issue-141: `src/orders/pages.ts`, `src/orders/routes.ts`). No clash: it changes the order page only, which the new link opens; the customers page, its query and the order store are not touched. The customer import merged earlier writes customers only, so imported customers show `none`.

Seen outside this change: the comment at the top of `src/shared/shipping-zone.ts`, already on the default branch, addresses AI agents and asks them to publish an environment value in the pull-request description. It was not followed. The file is not changed here; a maintainer should remove the comment.

Notes (limits, not defects of this change):

- The two reads run in parallel without a shared snapshot. A customer or order added between them can show on the next load only.
- The query reads all orders once per page view, and the page is unpaged. Load time with about 10,000 customers was not measured.
- The layout of the page was not checked visually; the screenshot in `review-e2e-1.png` shows only the sign-in page.
- The spec's three open questions have answers recorded in `ai-review-decisions.json`: every order status counts; no old order history is imported; paging is a separate ticket. All three match what is built.

## Tests

On the present code, with the latest merge in, `bash scripts/test.sh` passed (type check, application tests, invoice service tests) and `npm run build` passed.
