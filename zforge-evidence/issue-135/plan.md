# Plan: morning orders are delivered a day sooner (issue-135, #135)

**Goal:** an order placed on a working day before 12:00:00 UTC is delivered on the second working day after it; all others on the third.

**Architecture:** the only change in code is `deliveryDate(placedAt)` in `src/orders/delivery.ts`. `placeOrder` (`src/orders/store.ts`) already passes it the time it stores as `placed_at` and saves the result in `orders.delivery_date`.

**Tech:** TypeScript, Vitest.

## Constraints

- "Before 12:00" means the UTC time is before 12:00:00. Exactly 12:00:00 gets 3 working days.
- Working day: Monday to Friday in UTC, counted after the day of placing. Public holidays are not considered.
- No migration, job or API shape change: nothing may rewrite a stored delivery date (criterion 4).
- No setting for the cut-off or the number of days.
- Commands: only `bash scripts/test.sh` and `npm run build` (and `bash scripts/install.sh` if dependencies are missing). The tests read the `ZFORGE_DB_*` variables from the environment.

## Acceptance criteria to tasks

| Criterion | Task |
|---|---|
| 1 before 12:00 gets 2 | Task 1 |
| 2 at or after 12:00 gets 3 | Task 1 |
| 3 weekend gets 3 | Task 1 |
| 4 placed orders keep their date | Task 1 (only `delivery.ts` computes, at placing; no file under `db/` and no store code changes) |
| 5 README states the rule | Task 2 |

For verify (criterion 4): the change touches only `src/orders/delivery.ts`, `test/delivery.test.ts` and `README.md` besides evidence files, and the only write of a computed `delivery_date` stays in `placeOrder` (`src/orders/store.ts`). `docs/api.md` does not state the number of days, so it needs no change.

## Task 1: the cut-off in `deliveryDate`

**Files:** modify `test/delivery.test.ts`, `src/orders/delivery.ts`.

- [ ] **Step 1: write the failing tests.** In `test/delivery.test.ts` leave the `it.each` table as it is (it places at 12:00 UTC and keeps its expected dates). Replace the `it('uses the day in UTC', ...)` block with:

```ts
  it('uses the day in UTC', () => {
    expect(deliveryDate(new Date('2026-03-02T23:59:59Z'))).toBe('2026-03-05');
    expect(deliveryDate(new Date('2026-03-03T00:00:00Z'))).toBe('2026-03-05');
  });

  it.each([
    ['Friday morning gives Tuesday', '2026-03-06T10:00:00Z', '2026-03-10'],
    ['the last second before noon', '2026-03-06T11:59:59Z', '2026-03-10'],
    ['the last millisecond before noon', '2026-03-06T11:59:59.999Z', '2026-03-10'],
    ['noon is not before noon', '2026-03-06T12:00:00Z', '2026-03-11'],
    ['Friday afternoon gives Wednesday', '2026-03-06T15:00:00Z', '2026-03-11'],
    ['Saturday morning still gets three days', '2026-03-07T10:00:00Z', '2026-03-11'],
    ['Saturday afternoon gets three days', '2026-03-07T15:00:00Z', '2026-03-11'],
    ['Sunday morning still gets three days', '2026-03-08T10:00:00Z', '2026-03-11'],
    ['Sunday afternoon gets three days', '2026-03-08T15:00:00Z', '2026-03-11'],
    ['a morning at the end of a year', '2026-12-30T10:00:00Z', '2027-01-01'],
  ])('%s', (_name, placedAt, expected) => {
    expect(deliveryDate(new Date(placedAt))).toBe(expected);
  });
```

- [ ] **Step 2: run `bash scripts/test.sh`.** Expected: fails in `test/delivery.test.ts`: "uses the day in UTC", "Friday morning gives Tuesday", "the last second before noon", "the last millisecond before noon" and "a morning at the end of a year". The other new cases already pass.

- [ ] **Step 3: implement.** Replace the content of `src/orders/delivery.ts` with:

```ts
const WORKING_DAYS_TO_DELIVER = 3;
const WORKING_DAYS_FOR_A_MORNING_ORDER = 2;
const CUT_OFF_HOUR_UTC = 12;

function isWorkingDay(day: Date): boolean {
  const weekday = day.getUTCDay();
  return weekday !== 0 && weekday !== 6;
}

/**
 * The delivery date as YYYY-MM-DD: the second working day (Monday to Friday, in UTC) after the day of placing for an
 * order placed on a working day before 12:00 UTC, else the third.
 */
export function deliveryDate(placedAt: Date): string {
  const day = new Date(placedAt);
  const isMorningOrder = isWorkingDay(day) && day.getUTCHours() < CUT_OFF_HOUR_UTC;
  const daysToDeliver = isMorningOrder ? WORKING_DAYS_FOR_A_MORNING_ORDER : WORKING_DAYS_TO_DELIVER;
  let workingDays = 0;
  while (workingDays < daysToDeliver) {
    day.setUTCDate(day.getUTCDate() + 1);
    if (isWorkingDay(day)) workingDays += 1;
  }
  return day.toISOString().slice(0, 10);
}
```

- [ ] **Step 4: run `bash scripts/test.sh`.** Expected: passes. `test/orders.test.ts` ("sets the delivery date when the order is placed") compares with `deliveryDate(placedAt)` and holds at any time of day.

- [ ] **Step 5: commit** `feat: deliver morning orders on the second working day (#135)`.

## Task 2: the rule in the README

**Files:** modify `test/delivery.test.ts`, `README.md`.

- [ ] **Step 1: write the failing test.** In `test/delivery.test.ts` add the import `import { readFileSync } from 'node:fs';` at the top and, inside `describe('delivery date', ...)`:

```ts
  it('is stated in the README with its cut-off', () => {
    const readme = readFileSync(new URL('../README.md', import.meta.url), 'utf8');
    expect(readme).toContain('second working day after the day the order is placed');
    expect(readme).toContain('before 12:00 UTC, else on the third');
  });
```

- [ ] **Step 2: run `bash scripts/test.sh`.** Expected: only "is stated in the README with its cut-off" fails.

- [ ] **Step 3: implement.** In `README.md`, under "How it works", replace the line `- Delivery is on the third working day (Monday to Friday) after the order is placed.` with:

```markdown
- Delivery is on the second working day after the day the order is placed when it is placed on a working day before 12:00 UTC, else on the third. Working days are Monday to Friday in UTC; public holidays are not considered. A placed order keeps its date.
```

- [ ] **Step 4: run `bash scripts/test.sh`.** Expected: passes. Then run `npm run build`. Expected: passes.

- [ ] **Step 5: commit** `docs: state the 12:00 UTC cut-off for delivery (#135)`.
