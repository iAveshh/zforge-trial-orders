/** RFC 4180: a field with a comma, a quote or a line break is quoted, and its quotes are doubled. */
export function csvField(value: string): string {
  if (!/[",\r\n]/.test(value)) return value;
  return `"${value.replaceAll('"', '""')}"`;
}

/** One row, ended by CRLF as RFC 4180 asks. */
export function csvLine(fields: string[]): string {
  return `${fields.map(csvField).join(',')}\r\n`;
}
