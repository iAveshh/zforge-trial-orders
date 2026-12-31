# End to end: warehouses by city (issue-237)

The app ran at http://127.0.0.1:3000. I signed in as the admin account from the app log and sent requests with `review http`. Browser pages were not needed: the criteria are about the API, and the warehouse pages are unchanged.

## Criterion by criterion

1. **Only the warehouses of the city, same fields and order.** Pass. `GET /api/warehouses` with `city=Millbrook` returned only Main, with id, name, city and phone.
2. **Case and spaces make no difference.** Pass. `city= millbrook ` returned Main, the same as `city=Millbrook`.
3. **A city with no warehouse gives 200 and an empty list.** Pass. `city=Mill` and `city=Nowhere` each returned 200 with `{"warehouses":[]}`.
4. **Without city, the answer is unchanged.** Pass. The unfiltered list returned Main in the same shape as before.
5. **Drivers can read the list on their tablets.** Not checked. This is a person's check on real tablets. The app cannot show it.
6. **A blank city gives the same answer as without it.** Pass. `city=` returned Main, the same as no city.

`%` and `_` were also sent as the city. Both returned an empty list, so they match nothing.

No screenshots were taken.
