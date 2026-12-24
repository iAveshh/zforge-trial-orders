import type { Route } from '../http/router.js';
import { listEmails } from './store.js';

export const emailRoutes: Route[] = [
  { method: 'GET', path: '/api/emails', handle: async ({ pool }) => ({ json: { emails: await listEmails(pool) } }) },
];
