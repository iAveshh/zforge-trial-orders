# Find the warehouses of one city over the API

## Why

The driver app downloads every warehouse and then picks out its own city. The API can now answer for one city, so the app receives only the list it needs.

## What changed

The warehouse list can now be asked for one city, and returns only the warehouses of that city.

- The warehouse list accepts an optional city, for example `city=Millbrook`.
- Only the full city name matches; a partial name such as "Mill" finds nothing.
- Letter case and spaces around the city are ignored.
- A city with no warehouse gives an empty list, not an error.
- A blank city, or no city, gives the full list as before.

## How verified

The full test suite passed and the build ran without errors.

- AC1: Test "lists only the warehouses of the city asked for, equal to the matching entries of the full list" - passed
- AC2: Test "ignores letter case and spaces around the city" - passed
- AC3: Test "answers an empty list for a partial or unknown city" - passed
- AC4: Test "lists the Main warehouse with its id, name and city" in warehouses.test.ts - passed
- AC5: Drivers read the list on their tablets - not verified
- AC6: Test "gives the full list for a blank city, the same as without city" - passed

Manual checks: none. The tablet check (AC5) is a person's check, and no test covers it.

## Risk and rollback

- A city spelled differently, such as "Mill brook", gets an empty list. This is intended.
- Whether drivers can read the list on their tablets is not covered by any test.
- **Not checked:** the tablet check (AC5). A person must confirm it on real tablets before drivers rely on the change.
- **To undo:** revert the change on this branch. No stored data changes and no migration is part of this change, so no data must be restored.

## Out of scope

- The warehouse pages of the web app stay as they are.
- The route for one warehouse and the route that creates a warehouse stay as they are.
- Partial city names, such as "Mill", do not match.
