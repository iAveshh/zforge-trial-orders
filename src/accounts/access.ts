import { AsyncLocalStorage } from 'node:async_hooks';
import type pg from 'pg';
import { notFound } from '../http/errors.js';
import type { Role } from './store.js';

/** The account of a live session, without its password hash. A live session is always of an active account. */
export interface ViewerAccount {
  id: number;
  email: string;
  role: Role;
  customerId: number | null;
  active: boolean;
}

/** The only method and path pairs reachable without a session. Their spellings are not open. */
export const OPEN_ROUTES: readonly { method: string; path: string }[] = [
  { method: 'GET', path: '/health' },
  { method: 'GET', path: '/sign-in' },
  { method: 'POST', path: '/sign-in' },
  { method: 'POST', path: '/api/sign-in' },
  { method: 'POST', path: '/api/sign-out' },
];

export function isOpen(method: string, path: string): boolean {
  return OPEN_ROUTES.some((route) => route.method === method && route.path === path);
}

/** The viewer of the request being answered. Set by the app around each handler; undefined with no session. */
export const viewerStore = new AsyncLocalStorage<ViewerAccount | undefined>();

export function currentViewer(): ViewerAccount | undefined {
  return viewerStore.getStore();
}

export function isCustomer(account: ViewerAccount | undefined): boolean {
  return account?.role === 'customer';
}

/**
 * For a customer, the order must belong to the customer's account; otherwise the answer is the one for an
 * unknown order. Admin and staff pass through.
 */
export async function assertOrderOf(pool: pg.Pool, account: ViewerAccount | undefined, orderId: number): Promise<void> {
  if (account?.role !== 'customer') return;
  const { rows } = await pool.query('SELECT customer_id FROM orders WHERE id = $1', [orderId]);
  if (rows[0]?.customer_id !== account.customerId) throw notFound('Order');
}

/** For a customer, the invoice must be of one of the customer's orders. */
export async function assertInvoiceOf(pool: pg.Pool, account: ViewerAccount | undefined, invoiceId: number): Promise<void> {
  if (account?.role !== 'customer') return;
  const { rows } = await pool.query(
    'SELECT o.customer_id FROM invoices i JOIN orders o ON o.id = i.order_id WHERE i.id = $1',
    [invoiceId],
  );
  if (rows[0]?.customer_id !== account.customerId) throw notFound('Invoice');
}

/** For a customer, the return must be of one of the customer's orders. */
export async function assertReturnOf(pool: pg.Pool, account: ViewerAccount | undefined, returnId: number): Promise<void> {
  if (account?.role !== 'customer') return;
  const { rows } = await pool.query(
    'SELECT o.customer_id FROM returns r JOIN orders o ON o.id = r.order_id WHERE r.id = $1',
    [returnId],
  );
  if (rows[0]?.customer_id !== account.customerId) throw notFound('Return');
}
