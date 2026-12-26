# End to end checks

Data: customer 1 had shipped order 1 (BOX-1 30 + 20, TAPE-1 40) and placed order 11 (BOX-1 5), so the largest earlier quantity was 50. Pages were read signed in as admin, staff or customer.

1. Pass: `GET /orders/4` (draft of 5,000) names BOX-1, 5000 and 50 above the lines table.
2. Pass: `GET /orders/2` (500) shows no warning; `GET /orders/3` (501) shows one, also to the customer account that owns it.
3. Pass: `GET /orders/4` (5,000 after 50) shows the warning.
4. Pass: `GET /orders/5` (300 + 201 of one product) warns as 501; `GET /orders/6` (300 each of two products) shows none; the earlier lines 30 + 20 count as 50.
5. Pass: `GET /orders/7` (501 of a product never ordered) warns against 50.
6. Pass: `GET /orders/4` (5,000), read before the customer had any placed or shipped order, shows no warning.
7. Pass: a draft, a cancelled draft, a placed then cancelled order and another customer's placed order, 4,000 each, leave the number at 50 (`GET /orders/3`).
8. Pass: `POST /orders/4/place` answers 303 to the order page, and the order is placed.
9. Pass: `GET /orders/4` after placing shows status placed and no warning.

The 10 times rule is the one the last answer on the pull request confirms.

Load: 100 page requests at once, all 200, slowest 241 ms.

Not checked: the look of the warning in a browser. The screenshot command cannot sign in, so no screenshot was taken this round. The style was read in the page source only.
