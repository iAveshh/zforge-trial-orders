import type { Route } from '../http/router.js';
import { listEmails, resendEmail } from './store.js';

export const emailRoutes: Route[] = [
  { method: 'GET', path: '/api/emails', handle: async ({ pool }) => ({ json: { emails: await listEmails(pool) } }) },
  {
    method: 'POST',
    path: '/api/emails/:id/resend',
    handle: async ({ pool, id }) => ({ json: await resendEmail(pool, id) }),
  },
  {
    method: 'POST',
    path: '/emails/:id/resend',
    handle: async ({ pool, id }) => ({ redirect: `/orders/${(await resendEmail(pool, id)).orderId}` }),
  },
];
