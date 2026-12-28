# End to end checks

Four of the five criteria were tried on the running app, signed in, and all four passed.

1. **Pass.** With two customers, the customers page shows "2 customers" directly above its table (`GET /customers`, 200).
2. **Pass.** With one customer, it shows "1 customer" (`GET /customers`, 200, as admin; the same as staff).
3. **Not tried live.** The app started with one customer, so an empty list could not be shown. A passing test covers "0 customers".
4. **Pass.** Sorted by city, the row order changes and the page still shows "2 customers" (`GET /customers` with `sort=city`, 200).
5. **Pass.** The customers API returns only its list (`GET /api/customers`, 200). The overview shows its own number and no new line (`GET /`, 200).

Also checked:

- A customer account is still refused on the customers page (403).
- 40 page requests at once all answered 200, the slowest in 114 ms.

One customer was added for these checks (`POST /api/customers`, 201). No screenshot was taken: the page needs a sign-in, and the screenshot command takes no session. The look of the line was therefore not checked.
