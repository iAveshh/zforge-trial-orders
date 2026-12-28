import { stringify } from 'csv-stringify/sync';
import { formatCents } from '../shared/text.js';
import type { ReturnsRow } from './store.js';

const COLUMNS = ['code', 'name', 'unopened', 'damaged', 'refunds'] as const;

/** The returns report as CSV: a header, then one row per product, in the order given. Made like the orders export. */
export function returnsCsv(rows: ReturnsRow[]): string {
  return stringify(
    rows.map((row) => ({
      code: row.code,
      name: row.name,
      unopened: String(row.unopened),
      damaged: String(row.damaged),
      refunds: formatCents(row.refundCents),
    })),
    {
      header: true,
      columns: [...COLUMNS],
      record_delimiter: 'windows',
      quoted_match: /[\r\n]/,
    },
  );
}
