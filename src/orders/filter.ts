import { STATUSES, type Status } from './status.js';

/** The status to show from the query string. One value only, and it must be a known status; anything else shows all orders. */
export function parseStatusFilter(query: URLSearchParams): Status | undefined {
  const values = query.getAll('status');
  if (values.length !== 1) return undefined;
  return STATUSES.find((status) => status === values[0]);
}

/** A copy of the rows with this status; with no status, a copy of every row. The input is not changed. */
export function filterByStatus<T extends { status: Status }>(rows: T[], status: Status | undefined): T[] {
  return status === undefined ? [...rows] : rows.filter((row) => row.status === status);
}
