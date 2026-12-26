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
