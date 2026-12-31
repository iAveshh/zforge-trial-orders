import type pg from 'pg';
import type { Html } from '../web/html.js';
import type { ViewerAccount } from '../accounts/access.js';
import { MAX_ID, type Fields } from './input.js';

export interface Context {
  pool: pg.Pool;
  invoiceServiceUrl: string;
  /** The :id of the path, or 0 when the route has none. */
  id: number;
  /** The posted fields; empty for GET. */
  fields: Fields;
  /** The query string of the request; empty when there is none. */
  query: URLSearchParams;
  /** The token of the session cookie, or undefined when there is none. */
  session: string | undefined;
  /** The account of the live session, or undefined. Always undefined for an open route. */
  account: ViewerAccount | undefined;
}

type Headers = Record<string, string | string[]>;

export type Reply =
  | { status?: number; json: unknown; headers?: Headers }
  | { status?: number; page: Html; headers?: Headers }
  | { status?: number; text: string; contentType: string; filename?: string; headers?: Headers }
  | { redirect: string; headers?: Headers }
  | { status: 204; empty: true; headers?: Headers };

export interface Route {
  method: 'GET' | 'POST' | 'PUT';
  /** A path such as /orders/:id/lines. */
  path: string;
  /** True when a customer account may call this route. Every other route answers 403 to a customer. */
  customerAllowed?: boolean;
  handle(context: Context): Promise<Reply>;
}

/** The method, path pattern and customer flag of every route, for the tests that enumerate them. */
export function routePatterns(routes: Route[]): { method: string; path: string; customerAllowed: boolean }[] {
  return routes.map((route) => ({
    method: route.method,
    path: route.path,
    customerAllowed: route.customerAllowed === true,
  }));
}

/** The route for a request, or undefined. An :id must be a positive whole number. */
export function findRoute(routes: Route[], method: string, path: string): { route: Route; id: number } | undefined {
  const parts = path.split('/');
  for (const route of routes) {
    if (route.method !== method) continue;
    const pattern = route.path.split('/');
    if (pattern.length !== parts.length) continue;
    let id = 0;
    const matches = pattern.every((expected, index) => {
      const part = parts[index]!;
      if (expected !== ':id') return expected === part;
      if (!/^[1-9]\d{0,9}$/.test(part) || Number(part) > MAX_ID) return false;
      id = Number(part);
      return true;
    });
    if (matches) return { route, id };
  }
  return undefined;
}
