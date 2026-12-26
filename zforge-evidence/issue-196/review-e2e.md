# End to end checks

Checked on the running app with the review sessions. Test data: the one customer already there (United Kingdom) plus 8 added through `POST /api/customers` (all 201), with the countries France, "  FRANCE ", france, Germany twice, austria twice and `<b>Land</b>`.

- AC1: pass. `GET /customers` as staff: 200, "Customers per country" sits between the customers table and "Add a customer", each country once.
- AC2: pass. Numbers in the order 3, 2, 2, 1, 1.
- AC3: pass. austria before Germany; `<b>Land</b>` before United Kingdom.
- AC4: pass for case only. France, FRANCE and france are one row, "France 3". The API trims spaces before storing, and the lowest id was also first by name, so stored spaces and the lowest-id rule are shown by the unit test, not live.
- AC5: pass. The numbers add up to 9; the table has 9 rows.
- AC6: not exercised live (the review database starts with a customer that cannot be deleted). Shown by a passing test.
- AC7: pass. The country is sent as `&lt;b&gt;Land&lt;/b&gt;`.
- AC8: pass. `GET /api/customers`: 200 with the same nine keys; the table columns and form fields are unchanged.

Also: `GET /customers` with a customer session answers 403, so customer accounts do not see the numbers.

`review-e2e-1.png` (`/customers`) shows only the sign-in page, because the screenshot was taken without a session. The look of the new table was therefore not checked in a browser; its HTML was read.

The 8 customers were sent as one burst to create test data. It was not a load check of this change, which only reads.
