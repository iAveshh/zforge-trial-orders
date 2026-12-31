# Review: the warehouse of an order over the API

## Result

The call returns five fields, not the four the spec names. The fifth, `hours`, is there because issue 236 made every warehouse answer show the opening hours. One clash with that change was found and fixed. The rest of the spec is met.

## Findings

### 1. The new call dropped the opening hours (fixed)

Issue 236 says every warehouse answer shows the opening hours. The new call picked four fields and left `hours` out, so it broke that rule.

Fix: the call now returns the whole warehouse as the warehouse read returns it, with `hours` included. The test that checked the exact keys now expects five. The API document row names `hours` too.

Committed as `4fb1d19` and pushed to the PR branch. The test suite and the build pass on that code.

### 2. The spec and the plan still say four fields (open, for the approver)

Acceptance criterion 1 of the spec and the plan's first task still name four fields. The call answers five. The spec's Assumptions say the fields match the single-warehouse answer, which has carried `hours` since issue 236, so five is the spec's intent. The spec is a record that zforge writes, so it was not edited here. The approver should read criterion 1 as "id, name, city, phone and hours".

## Acceptance criteria

- AC1 (200 with the warehouse fields): test passes; checks five keys, see finding 1.
- AC2 (unknown order gets the same 404 as the order call): test passes.
- AC3 (admin and staff read any order): test passes for the staff account.
- AC4 (customer gets 403, also for its own order): test passes.
- AC5 (API document lists the call in the Orders table): test passes.

## Clashes with the changes merged in

- Issue 236 (opening hours): finding 1, fixed. Its migration `032` adds the `hours` column; this change does not touch it and stores nothing.
- Issue 237 (city filter on the warehouse list): no shared names or numbers. The new call does not use the list route.

## Data

This change writes no data and converts none. Reading the warehouse of an order does not depend on any rule the other changes added, apart from the `hours` field.
