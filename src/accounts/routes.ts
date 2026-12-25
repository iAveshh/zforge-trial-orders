import { AppError } from '../http/errors.js';
import type { Route } from '../http/router.js';
import { clearedSessionCookie, sessionCookie } from './cookie.js';
import { signInPage } from './pages.js';
import { createAccountAs, signIn } from './service.js';
import { deleteSession, findSessionAccount } from './store.js';

/** A failed sign-in throws an AppError, which the app answers as a page or as JSON, as for every route. */
export const accountRoutes: Route[] = [
  {
    method: 'GET',
    path: '/sign-in',
    handle: async () => ({ page: signInPage() }),
  },
  {
    method: 'GET',
    path: '/api/me',
    handle: async ({ pool, session }) => {
      const account = session === undefined ? undefined : await findSessionAccount(pool, session);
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
    handle: async ({ pool, fields, session }) => {
      // The body checks run in the app before this handler; the sign-in and admin checks run in the service.
      const caller = session === undefined ? undefined : await findSessionAccount(pool, session);
      return { status: 201, json: await createAccountAs(pool, caller, fields) };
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
