# Security review of issue-130

Scan performed: manual reading of the diff against the base branch, including the change made after the AI review.

- Injection: the new SQL passes order, product and warehouse ids and the search text as parameters. The only interpolated text is made of constants (PLACED_LINES, the column list, the join) and a constant subquery. No issue.
- HTML output: the new page cell prints a number computed by the database. No issue.
- Authorization and authentication: no route added and no customerAllowed flag changed. The products, transfer and place routes stay closed to customer accounts, so the stock numbers in refusal messages and in `available` reach staff and admins only. No issue.
- Secrets in code or logs: none added; no new logging. No issue.
- Dependencies: package files, scripts, migrations and workflows are unchanged. No issue.
- Deserialization and command execution: none added. No issue.
- Concurrency and denial of service: placing locks the order's products and their stock rows for the transaction, so placings and transfers of the same product take turns. The lock order is consistent. The product list sums the placed order lines once per query. There is no index on order_lines.product_id, so that sum may read all order lines, and it slows as the order history grows; the list also feeds the staff order pages and the price list page. An index would need a migration, which the spec excludes.
