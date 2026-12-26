/** 1250 as "12.50". */
export function formatCents(cents: number): string {
  const whole = Math.abs(cents);
  return `${cents < 0 ? '-' : ''}${Math.floor(whole / 100)}.${String(whole % 100).padStart(2, '0')}`;
}

/** A price for a list: from 100.00 in whole units, rounded half up (123450 as "1235"); below that as formatCents. */
export function formatListPrice(cents: number): string {
  return cents >= 10000 ? String(Math.floor((cents + 50) / 100)) : formatCents(cents);
}

/** A weight for a list: from 1000 g in kilograms with one decimal, rounded half up (1250 as "1.3 kg"); below that "900 g". */
export function formatWeight(grams: number): string {
  if (grams < 1000) return `${grams} g`;
  const tenths = Math.floor((grams + 50) / 100);
  return `${Math.floor(tenths / 10)}.${tenths % 10} kg`;
}

/** "12.5" as 1250, without floating point; NaN for anything that is not a number with at most two decimals. */
export function parseHundredths(text: string): number {
  const match = /^(\d{1,9})(?:\.(\d{1,2}))?$/.exec(text.trim());
  if (!match) return Number.NaN;
  return Number(match[1]) * 100 + Number((match[2] ?? '').padEnd(2, '0'));
}

/** The first letters of up to four words, in capitals: "Blue widget, large" is "BWL". */
export function shortCode(text: string): string {
  const words = text.match(/[\p{L}\p{N}]+/gu) ?? [];
  return words
    .slice(0, 4)
    .map((word) => [...word][0]!.toUpperCase())
    .join('');
}
