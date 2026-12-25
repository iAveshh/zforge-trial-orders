/** The number of orders on one page of the order list. */
export const PAGE_SIZE = 50;

/**
 * The page the query asks for. No `page` is the first page. A page that is not a whole number from 1 (zero, a
 * sign, a leading zero, a decimal, an exponent, text, empty, repeated or above the safe integer range) is null.
 */
export function parsePage(query: URLSearchParams): number | null {
  const values = query.getAll('page');
  if (values.length === 0) return 1;
  if (values.length !== 1) return null;
  const [value] = values as [string];
  if (/^[1-9][0-9]*$/.test(value) && Number.isSafeInteger(Number(value))) return Number(value);
  return null;
}

/** The number of the last page: at least 1, so an empty list still has a page. */
export function lastPage(count: number): number {
  return Math.max(1, Math.ceil(count / PAGE_SIZE));
}

/** The rows of one page, counted from 1. A page past the last one has no rows. */
export function pageOf<T>(rows: T[], page: number): T[] {
  return rows.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
}
