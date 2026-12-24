import { formatCents } from '../shared/text.js';
import type { OrderExportRow } from './store.js';

/** RFC 4180: a field with a comma, a quote or a line break is quoted, and its quotes are doubled. */
export function csvField(value: string): string {
  if (!/[",\r\n]/.test(value)) return value;
  return `"${value.replaceAll('"', '""')}"`;
}

/** One row, ended by CRLF as RFC 4180 asks. */
export function csvLine(fields: string[]): string {
  return `${fields.map(csvField).join(',')}\r\n`;
}

/** The orders export: a header, then one row per order, in the order given. */
export function ordersCsv(rows: OrderExportRow[]): string {
  return [
    csvLine(['order', 'customer', 'status', 'created', 'delivery', 'total']),
    ...rows.map((row) =>
      csvLine([
        String(row.id),
        row.customerName,
        row.status,
        row.createdAt.toISOString().slice(0, 10),
        row.deliveryDate ?? '',
        formatCents(row.totalCents),
      ]),
    ),
  ].join('');
}
