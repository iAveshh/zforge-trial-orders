# Show the weight in kilograms (issue-187, #187)

## Problem

The products page shows every weight as a number of grams under the column "Weight (g)". For heavy goods such as pallets the large numbers are hard to read.

## Goals

- On the products page, weights of 1,000 g or more read in kilograms with one decimal.
- Lower weights read in grams.
- Each weight carries its unit.

## Non-goals

- The product form (its "Weight (g)" field still takes whole grams).
- The API, which keeps returning `weightGrams` in grams.
- Stored data, shipping calculation and any database change.

## Design

This is a display-only change in the server-rendered TypeScript application. It changes no API or contract, needs no migration or feature flag, and adds no logging.

- Add a pure function `formatWeight(grams)` to `src/shared/text.ts`, next to the other display formatters. Below 1000 it returns `<grams> g`. From 1000 it returns the kilograms with one decimal and ` kg`.
- Rounding is half up, computed in whole numbers (tenths of a kilogram as `floor((grams + 50) / 100)`), as `formatListPrice` does for prices. So 1000 is `1.0 kg`, 1249 is `1.2 kg` and 1250 is `1.3 kg`.
- The unit is chosen from the stored grams, so 999 stays `999 g`.
- In `src/products/routes.ts` the weight cell of the products table uses `formatWeight`, and its column heading changes from "Weight (g)" to "Weight", because each value now names its unit.
- The output has no thousands separator, like the other numbers on the page (10,000,000 g reads `10000.0 kg`).

## Alternatives

- Format with `(grams / 1000).toFixed(1)`: shorter, but binary floating point rounds some halves down (1150 gives `1.1`).
- Keep the heading "Weight (g)" and add units only to heavy rows: the heading would contradict the `kg` values.
- Show both units in a cell: the ticket asks for one and it would make the column harder to read.

## Acceptance criteria

1. On the products page a product weighing 900 g shows `900 g`.
2. On the products page a product weighing 999 g shows `999 g`, and one weighing 1000 g shows `1.0 kg`.
3. On the products page a product weighing 1200 g shows `1.2 kg`.
4. A weight of 1000 g or more is rounded half up to one decimal: 1249 g shows `1.2 kg` and 1250 g shows `1.3 kg`.
5. The heading of the weight column in the products table is "Weight", without "(g)".
6. `GET /api/products` still returns `weightGrams` as a whole number of grams (1200 for the product in criterion 3).
7. The product form still labels its field "Weight (g)" and stores the number entered as grams.

## Risks and rollback

The risk is low: only the text of one table column changes, with no data, API or migration change. Anything that reads the weight out of the page's HTML would see the new text; nothing in the repository was found doing so. Rollback is reverting the pull request.

## Assumptions

- "Heavy" means 1,000 g or more, as the acceptance criteria say. It is unrelated to the 30 kg limit for heavy shipping.
- One decimal is rounded half up; the ticket does not say how to round.
- The column heading loses "(g)".
- The products page is the only page in scope.

## Open questions

None.
