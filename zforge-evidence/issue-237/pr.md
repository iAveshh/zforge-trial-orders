# Find the warehouses of one city over the API

## Why

The driver app downloads every warehouse and picks out one city itself. The API should answer for one city, so the app receives only what it needs.

## What changed

Drivers' app can now ask the API for the warehouses of one city and get only those.

- The warehouse list accepts an optional city. Without it, or with a blank one, the answer is the full list, as before.
- The city match ignores letter case and spaces around the city.
- Only the full city name matches. A partial name such as "Mill" gives an empty list.
- The answer has the same fields and order as the full list.
- The API documentation describes the new option.

## How verified

- AC1: Test "lists only the warehouses of the city asked for, equal to the matching entries of the full list" in warehouses-city.test.ts - passed
- AC2: Test "ignores letter case and spaces around the city" in warehouses-city.test.ts - passed
- AC3: Test "answers an empty list for a partial or unknown city, with status 200" in warehouses-city.test.ts - passed
- AC4: Test "lists the Main warehouse with its id, name and city" in warehouses.test.ts - passed
- AC5: Drivers read the list on their tablets - not verified
- AC6: Test "gives the full list for a blank city, the same as without city" in warehouses-city.test.ts - passed

The full test run and the build passed before this verification. zforge runs them again on the final code.

## Risk and rollback

- Low risk. No stored data changes, and no database migration is needed.
- A city spelled differently, such as "Mill brook", gets an empty list. This is intended.
- **Not checked:** drivers reading the list on their tablets. A person checks this on real tablets before drivers use the change. No automated test covers it.
- **To undo:** revert the change. No data needs restoring.

## Out of scope

- The warehouse pages of the web app.
- The route that shows one warehouse, and the route that creates a warehouse.
- Partial city names such as "Mill", which do not match.
