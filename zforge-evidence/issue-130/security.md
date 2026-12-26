# Security review of issue-130

Scan performed: manual reading of the diff against the base branch, including the change made after the AI review and the merge conflict resolution.

- Injection: the new SQL passes order, product and warehouse ids, the search text and the barcode as parameters. The only interpolated text is made of constants (PLACED_LINES, the column list, the join) and a constant subquery. No issue.
- HTML output: the new page cell prints a number computed by the database. No issue.
- Authorization and authentication: this change adds no route and changes no customerAllowed flag. The products, scan, transfer and place routes stay closed to customer accounts (the barcode tests cover the refusal of a customer on scan), so `available`, also in the scan answer, and the stock numbers in refusal messages reach staff and admins only. No issue.
- Secrets in code or logs: none added; no new logging. No issue.
- Dependencies: this change leaves package files, scripts, migrations and workflows as they are on the base branch. No issue.
- Deserialization and command execution: none added. No issue.
- Concurrency and denial of service: placing locks the order's products and their stock rows for the transaction, so placings and transfers of the same product take turns. The lock order is consistent. There is no index on order_lines.product_id, so the sum of the placed lines may read all order lines; this applies to the product list, the pages that use it, and likely each barcode scan and product add. It slows as the order history grows. An index would need a migration, which the spec excludes. Not blocking.
