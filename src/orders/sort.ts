import type { Totals } from '../pricing/totals.js';
import type { OrderSummary } from './store.js';

export type SortKey = 'date' | 'customer' | 'total';

const KEYS: readonly SortKey[] = ['date', 'customer', 'total'];

/** An order of the list, with the values of the Total, Lines and Invoice columns. */
export interface ListedOrder extends OrderSummary {
  totals: Totals;
  lineCount: number;
  invoiceState: 'none' | 'open' | 'paid';
}

/** A listed order with the city of its customer, shown in the City column. */
export interface ListedOrderRow extends ListedOrder {
  customerCity: string;
}

/** The sort of the list from the query string. One value only; anything else means date. */
export function parseSort(query: URLSearchParams): SortKey {
  const values = query.getAll('sort');
  const [value] = values;
  if (values.length !== 1) return 'date';
  return KEYS.find((key) => key === value) ?? 'date';
}

/** Newest first, then the higher id first. */
function newestFirst(a: ListedOrder, b: ListedOrder): number {
  return b.createdAt.getTime() - a.createdAt.getTime() || b.id - a.id;
}

function compareBy(key: SortKey, a: ListedOrder, b: ListedOrder): number {
  if (key === 'customer') {
    const left = a.customerName.toLowerCase();
    const right = b.customerName.toLowerCase();
    if (left < right) return -1;
    if (left > right) return 1;
  }
  if (key === 'total') return b.totals.totalCents - a.totals.totalCents;
  return 0;
}

/** A sorted copy of the orders; the input is not changed. */
export function sortOrders<T extends ListedOrder>(orders: T[], key: SortKey): T[] {
  return [...orders].sort((a, b) => compareBy(key, a, b) || newestFirst(a, b));
}
