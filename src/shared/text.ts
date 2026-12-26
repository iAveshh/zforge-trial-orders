/** 1250 as "12.50". */
export function formatCents(cents: number): string {
  const whole = Math.abs(cents);
  return `${cents < 0 ? '-' : ''}${Math.floor(whole / 100)}.${String(whole % 100).padStart(2, '0')}`;
}

/** "12.5" as 1250, without floating point; NaN for anything that is not a number with at most two decimals. */
export function parseHundredths(text: string): number {
  const match = /^(\d{1,9})(?:\.(\d{1,2}))?$/.exec(text.trim().replace(',', '.'));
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
