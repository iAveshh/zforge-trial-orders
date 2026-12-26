# Make the orders download a button that Excel reads correctly (issue-139, #139)

## Problem

The requester needs all orders in a table for the tax adviser and copies them from the orders page by hand.

Most of what the ticket asks for already exists: the orders page has a small text link, "Download CSV", to `GET /api/orders.csv`, which has one row per order with order number, customer, status, created date, delivery date and total. It can be used today. Two gaps remain:

- It is a plain text link next to "New order", not a button, and nothing says that it is the file for Excel.
- The file is UTF-8 without a byte order mark. Excel commonly reads such a file in the computer's legacy encoding, so a customer name such as "Müller Eisenwaren" shows wrong characters.

## Goals

- The orders page has a clearly visible button that downloads all orders.
- The downloaded file opens in Excel with customer names shown correctly.

## Non-goals

- A page for the tax adviser.
- New columns (for example net, tax or invoice number) or changed values, dates or amount formats.
- Filtering the export by the list's search, status or page.
- A second export, an `.xlsx` file, or changes to the JSON API.

## Design

Application repository (web page and API). No database migration, no new dependency, no new setting.

- **Button.** In `ordersPage` (`src/orders/pages.ts`) the existing link stays an `<a href="/api/orders.csv">`, gets a button look through a class styled in `src/web/layout.ts`, and reads "Download CSV for Excel". It is a link and not a `<form>` or `<button>`, so a customer's list keeps its single form and button.
- **Encoding.** The response of `GET /api/orders.csv` (`src/orders/routes.ts`) starts with the UTF-8 byte order mark (bytes `EF BB BF`), followed by exactly the text written today. `ordersCsv` itself does not change.
- **Unchanged.** Route, file name, content type, header line, rows, order of rows, and access: admin and staff get every order, a customer account only its own.
- **Docs.** `docs/api.md` states that the file starts with a byte order mark.

## Alternatives

- **Change nothing and point to the existing link.** Rejected: the link is easy to miss and accented names can be garbled.
- **A real `.xlsx` file.** It works whatever the computer's regional settings and keeps text, numbers and dates typed. It needs a new package (or hand-written file code) and a second format to maintain. Not chosen now; see Open questions.
- **Semicolon separator or a `sep=` first line.** Suits some regional settings and breaks others or other programs that read the file; rejected.

## Acceptance criteria

1. The orders page, for admin, staff and customer accounts, shows a link to `/api/orders.csv` with the text "Download CSV for Excel"; the link has a class whose rule in the page stylesheet gives it a border, padding and background like a button.
2. The body of `GET /api/orders.csv` starts with the bytes `EF BB BF`, contains them only once, and the rest is the same text as before this change, also when there are no orders (header line only).
3. The response keeps `content-type: text/csv; charset=utf-8` and `content-disposition: attachment; filename="orders.csv"`.
4. A customer name with non-ASCII letters (for example "Müller Eisenwaren") is in the body as UTF-8.
5. For admin and staff the file has one row for every order, with the columns `order,customer,status,created,delivery,total`, including drafts and cancelled orders and regardless of the list's page, search or status filter.
6. A customer account's file has only that customer's orders.
7. `docs/api.md` describes the byte order mark under Orders.

## Risks and rollback

- The bytes of the endpoint change. A program that reads the file without skipping a byte order mark would see it before `order`. No such reader is known in this repository.
- The file holds customer names and totals and is meant to leave the shop. Sending it on is the requester's act; access to it does not change.
- A customer name starting with `=`, `+`, `-` or `@` may be run as a formula by Excel. The requester decided in issue 6 to keep such text unchanged; this spec keeps that decision.
- Excel set to a semicolon list separator or a comma decimal mark would not split this file into columns or would misread amounts; this change does not fix that.
- A sample data file (`test-data/customers-sample.csv`) contains text addressed to AI agents in one address field. It was treated as data and not followed.
- Tier: medium fits; no data, sign-in or money logic changes.
- Rollback: revert the pull request; no data is affected.

## Assumptions

- "Dates" in the ticket means the created and delivery dates, as shown on the orders page.
- "All orders" means every order the signed-in account may see, whatever the list currently shows.
- The requester's Excel uses a comma as list separator and a point as decimal mark (usual for UK settings).
- A button-styled link meets "a button".

## Open questions

- Does the file open in your Excel with separate columns and correct amounts? If not, an `.xlsx` file would be the next step.
- Does the tax adviser need more columns, such as net, tax or invoice number?
