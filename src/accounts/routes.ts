import { AppError } from '../http/errors.js';
import type { Route } from '../http/router.js';
import { clearedSessionCookie, sessionCookie } from './cookie.js';
import { adminAccountsPage, signInPage } from './pages.js';
import { createAccountAs, signIn } from './service.js';
import { deleteSession, listAccounts } from './store.js';

/** A failed sign-in throws an AppError, which the app answers as a page or as JSON, as for every route. */
export const accountRoutes: Route[] = [
  {
    method: 'GET',
    path: '/sign-in',
    handle: async () => ({ page: signInPage() }),
  },
  {
    method: 'GET',
    path: '/admin/accounts',
    handle: async ({ pool, account }) => {
      // Only an admin sees the accounts. Any other live session, a customer's included, is refused.
      if (account?.role !== 'admin') throw new AppError(403, 'not_allowed', 'Only an admin can see the accounts');
      return { page: adminAccountsPage(await listAccounts(pool)) };
    },
  },
  {
    method: 'GET',
    path: '/api/me',
    customerAllowed: true,
    handle: async ({ account }) => {
      // The gate has looked the session up; a request without a live session never gets here.
      if (!account) throw new AppError(401, 'sign_in_required', 'Sign in first');
      return { status: 200, json: { email: account.email, role: account.role, customerId: account.customerId } };
    },
  },
  {
    method: 'POST',
    path: '/sign-in',
    handle: async ({ pool, fields }) => {
      const token = await signIn(pool, fields.email, fields.password);
      return { redirect: '/', headers: { 'set-cookie': sessionCookie(token) } };
    },
  },
  {
    method: 'POST',
    path: '/api/sign-in',
    handle: async ({ pool, fields }) => {
      const token = await signIn(pool, fields.email, fields.password);
      return { status: 200, json: { ok: true }, headers: { 'set-cookie': sessionCookie(token) } };
    },
  },
  {
    method: 'POST',
    path: '/api/accounts',
    handle: async ({ pool, fields, account }) => {
      // The body checks and the sign-in check run in the app before this handler; the admin check runs in the service.
      return { status: 201, json: await createAccountAs(pool, account, fields) };
    },
  },
  {
    method: 'POST',
    path: '/api/sign-out',
    handle: async ({ pool, session }) => {
      if (session !== undefined) await deleteSession(pool, session);
      return { status: 204, empty: true, headers: { 'set-cookie': clearedSessionCookie() } };
    },
  },
];
