import { stringify } from 'csv-stringify/sync';
import { formatCents } from '../shared/text.js';
import type { OrderExportRow } from './store.js';

const COLUMNS = ['order', 'customer', 'status', 'created', 'delivery', 'total', 'pieces'] as const;

/** The orders export: a header, then one row per order, in the order given. */
export function ordersCsv(rows: OrderExportRow[]): string {
  return stringify(
    rows.map((row) => ({
      order: String(row.id),
      customer: row.customerName,
      status: row.status,
      created: row.createdAt.toISOString().slice(0, 10),
      delivery: row.deliveryDate ?? '',
      total: formatCents(row.totalCents),
      pieces: String(row.pieces),
    })),
    {
      header: true,
      columns: [...COLUMNS],
      record_delimiter: 'windows',
      quoted_match: /[\r\n]/,
    },
  );
}
