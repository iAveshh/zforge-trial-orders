# End to end checks

Sent with `review http` to the running app, signed in as the review admin. Setup: a second warehouse (East) and two products, made through the API.

- AC1: pass. Main with rows of 4 and 8: `GET /warehouses/1` answered 200 with `<p class="count">12 pieces</p>` once, between the heading and the table.
- AC2: pass. East with one row of quantity 1: `GET /warehouses/2` answered 200 with `<p class="count">1 piece</p>`.
- AC3: pass. East with no product rows and Main with two rows of quantity 0: both pages answered 200 with `<p class="count">0 pieces</p>`.
- AC4: pass. `POST /warehouses/1/transfers` moving 1 piece from Main to East answered 303. Main went from `12 pieces` to `11 pieces`, East from `0 pieces` to `1 piece`.

Not done: no screenshot was taken, so the look of the page was not checked in a browser. `review screenshot /warehouses/1 1` stopped with "usage error: --playwright <dir> (or ZFORGE_PLAYWRIGHT_DIR) is required". The checks above read the HTML the app returned.

No burst was sent: the change only adds up rows the page already reads.
