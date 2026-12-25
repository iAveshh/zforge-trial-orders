import { AppError, invalid } from '../http/errors.js';
import { formWhole } from '../http/input.js';
import type { Route } from '../http/router.js';
import { clearedSessionCookie, sessionCookie } from './cookie.js';
import { adminAccountsPage, signInPage } from './pages.js';
import { createAccountAs, setAccountActive, signIn } from './service.js';
import { deleteSession, listAccounts } from './store.js';

/**
 * The customer id typed in the add form. A blank field is left out, as the API leaves it out; any other value is
 * read as a whole number, and anything that is not one is refused by the service.
 */
function formCustomerId(value: unknown): unknown {
  if (value === undefined || (typeof value === 'string' && value.trim() === '')) return undefined;
  return formWhole(value);
}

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
      return { page: adminAccountsPage(await listAccounts(pool), account.id) };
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
    path: '/admin/accounts',
    handle: async ({ pool, fields, account }) => {
      if (account?.role !== 'admin') throw new AppError(403, 'not_allowed', 'Only an admin can add an account');
      // The same service call as POST /api/accounts, so the same rules and the same answers apply.
      await createAccountAs(pool, account, {
        email: fields.email,
        password: fields.password,
        role: fields.role,
        customerId: formCustomerId(fields.customerId),
      });
      return { redirect: '/admin/accounts' };
    },
  },
  {
    method: 'POST',
    path: '/admin/accounts/:id/active',
    handle: async ({ pool, id, fields, account }) => {
      if (account?.role !== 'admin') throw new AppError(403, 'not_allowed', 'Only an admin can switch an account');
      if (fields.active !== 'on' && fields.active !== 'off') throw invalid('Active must be on or off');
      await setAccountActive(pool, account, id, fields.active === 'on');
      return { redirect: '/admin/accounts' };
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
