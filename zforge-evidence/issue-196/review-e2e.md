# End to end checks

Signed in as the made-up staff account. Seven customers were added with `POST /api/customers` (all 201), next to the one already there. Countries: France, "  FRANCE ", france, austria, Belgium, chile, `<b>Land</b>`, United Kingdom.

- AC1: pass. `GET /customers`: the headed list is between the customers table and the add form, with each country once.
- AC2: pass. `GET /customers`: France (3) comes first.
- AC3: pass. `GET /customers`: equal numbers are listed as `<b>Land</b>`, austria, Belgium, chile, United Kingdom.
- AC4: pass for case. `GET /customers`: France, FRANCE and france (ids 2, 6, 7) are one row, "France", 3. The API trims spaces when it saves, so stored surrounding spaces are covered by the passing tests only.
- AC5: pass. `GET /customers`: the numbers add up to 8, and the table has 8 rows.
- AC6: not exercised live, because the app starts with a customer. Covered by the passing page test on an empty database.
- AC7: pass. `GET /customers`: the country `<b>Land</b>` is escaped.
- AC8: pass. `GET /api/customers`: 200 with the same keys. The table columns and the form fields are present on the page.

Load: 50 `GET /customers` at once, all 200, slowest 113 ms.

Browser: `review-e2e-1.png` shows the sign-in page, because the screenshot command carries no session. The look of the new table was therefore not checked in a browser; its markup was read in the responses.
