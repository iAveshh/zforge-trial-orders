# End to end

Checked on the running app with `review http`, signed in as staff. Five customers were added first: Zed (Ashford), Echo (Bristol), Adam (Cardiff), Delta (bristol), Charlie (BRISTOL). "Review customer" (Portmouth) was already there.

1. Pass. `GET /customers?sort=city`: 200, cities Ashford, BRISTOL, bristol, Bristol, Cardiff, Portmouth.
2. Pass. Same request: the Bristol customers are listed Charlie, Delta, Echo, as on `/customers`.
3. Pass. `GET /customers` and `GET /customers?sort=city`: the City title follows Address and links to `/customers?sort=city`; every row shows its city.
4. Pass. `GET /customers`: 200, Adam, Charlie, Delta, Echo, Review customer, Zed.
5. Pass. `sort=` (empty), `sort=postcode` and `sort=city` sent twice: each 200 with the name order.
6. Pass. `GET /api/customers` with and without `sort=city`: the same body, in name order with the same keys.

Also checked:

- Clash with issue-196: the "Customers per country" table shows the same counts (United Kingdom 3, France 2, Spain 1) in both orders, below the customers table and above the form. No clash found.
- A customer account gets 403 on `/customers?sort=city`.

Not checked: the look of the page in a browser. The screenshot command cannot sign in, so `review-e2e-1.png` shows only the sign-in page. The layout was judged from the HTML and the style sheet; the table scrolls sideways when it is too wide.
