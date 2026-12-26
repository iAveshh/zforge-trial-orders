# End to end

Signed in as the made-up staff account from `app.log`. Five customers were added first through `POST /api/customers` (all 201): Zed/Ashford, Echo/Bristol, Adam/Cardiff, Delta/bristol, Charlie/BRISTOL. The app already had Review customer/Portmouth.

| Criterion | Request | Seen | Result |
| --- | --- | --- | --- |
| 1 | `GET /customers?sort=city` | 200; Ashford, BRISTOL, bristol, Bristol, Cardiff, Portmouth | pass |
| 2 | `GET /customers?sort=city` | the Bristol customers are listed Charlie, Delta, Echo | pass |
| 3 | `GET /customers` and `GET /customers?sort=city` | City after Address, title links to `/customers?sort=city`, the city in each row | pass |
| 4 | `GET /customers` | 200; Adam, Charlie, Delta, Echo, Review customer, Zed | pass |
| 5 | `GET /customers` with `sort=`, `sort=postcode`, and `sort=city` twice | each 200 in the name order | pass |
| 6 | `GET /api/customers`, with and without `sort=city` | 200; the same body, order and keys | pass |

`review-e2e-1.png` shows only the sign-in page: the screenshot command has no session. So the layout of the wider table was not seen in a browser; the checks above read the HTML.
