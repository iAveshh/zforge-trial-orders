const WORKING_DAYS_TO_DELIVER = 3;

/** The third working day (Monday to Friday, in UTC) after the order was placed, as YYYY-MM-DD. */
export function deliveryDate(placedAt: Date): string {
  const day = new Date(placedAt);
  let workingDays = 0;
  while (workingDays < WORKING_DAYS_TO_DELIVER) {
    day.setUTCDate(day.getUTCDate() + 1);
    const weekday = day.getUTCDay();
    if (weekday !== 0 && weekday !== 6) workingDays += 1;
  }
  return day.toISOString().slice(0, 10);
}
