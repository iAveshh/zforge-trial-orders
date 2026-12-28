# End to end checks

All five criteria passed on the running app, signed in as the made-up admin account. The checks started with no products. One product (BOLT-M6) was then added through the API.

1. **Pass.** Searching for ` zzz ` answered 200 and showed `No products found for "zzz"`.
2. **Pass.** That same page had no product table. The count line, search box and add form stayed.
3. **Pass.** Searching for `<b>bold</b>` showed the markup as escaped text in the message.
4. **Pass.** Searching for `bolt` showed the table with the product and no message.
5. **Pass.** With no products, the page with no search and with only spaces showed the empty table and no message. With one product and no search, the table showed it.

No screenshot was taken: the screenshot command cannot sign in, and the products page needs a session. The checks read the page's HTML, so how the message looks was not checked.
