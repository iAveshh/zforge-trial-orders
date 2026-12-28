import type { Status } from './status.js';
import type { OrderExportRow } from './store.js';

/** The orders of the export with one status, added up. */
export interface StatusSummary {
  status: Status;
  orders: number;
  pieces: number;
  totalCents: number;
}

/** One summary per status of the rows, in the order in which the statuses first appear. */
export function summaryByStatus(rows: OrderExportRow[]): StatusSummary[] {
  const summaries = new Map<Status, StatusSummary>();
  for (const row of rows) {
    const summary = summaries.get(row.status) ?? {
      status: row.status,
      orders: 0,
      pieces: 0,
      totalCents: 0,
    };
    summary.orders += 1;
    summary.pieces += row.pieces;
    summary.totalCents += row.totalCents;
    summaries.set(row.status, summary);
  }
  return [...summaries.values()];
}
