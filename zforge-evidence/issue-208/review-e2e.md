# End to end checks

All requests were `GET /products` on the running app, signed in as staff. No screenshots were taken.

- AC1: pass. A search for " zzz " answered 200 and showed `No products found for "zzz"`.
- AC2: pass. The same page held no product table.
- AC3: not tried live. The shell rules refused the request because of its angle brackets. A passing test covers it: `shows markup in the search text as text in the message (AC3)`.
- AC4: pass. After adding one product, a search for "bolt" showed the table with its row and no message.
- AC5: pass. With no products, no search and a search of only spaces both showed the empty table and no message.
- Extra check, quotes in the search text: **fail**. A search for `x" autofocus onfocus="alert(1)` answered 200 with `<input type="search" name="q" value="x" autofocus onfocus="alert(1)" />`. The text added its own code to the search box. The script itself was not run in a browser. See finding `search-box-quote-injection`.
