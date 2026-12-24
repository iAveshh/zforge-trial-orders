import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type pg from 'pg';
import { customerRoutes } from './customers/routes.js';
import { readFields } from './http/body.js';
import { AppError, notFound } from './http/errors.js';
import { findRoute, type Reply, type Route } from './http/router.js';
import { invoiceRoutes } from './invoices/routes.js';
import { orderRoutes } from './orders/routes.js';
import { productRoutes } from './products/routes.js';
import { errorPage } from './web/layout.js';
import { overviewRoutes } from './web/overview.js';

export interface AppOptions {
  pool: pg.Pool;
  invoiceServiceUrl?: string;
}

const HEALTH: Route = { method: 'GET', path: '/health', handle: async () => ({ json: { status: 'ok' } }) };

/** A browser sends Origin with every POST. One from another site is refused. */
function isForeign(request: IncomingMessage): boolean {
  const origin = request.headers.origin;
  if (origin === undefined) return false;
  return !URL.canParse(origin) || new URL(origin).host !== request.headers.host;
}

function send(response: ServerResponse, reply: Reply): void {
  if ('redirect' in reply) {
    response.writeHead(303, { location: reply.redirect }).end();
    return;
  }
  if ('text' in reply) {
    // The filename comes from code, never from a request.
    const headers: Record<string, string> = { 'content-type': reply.contentType, 'x-content-type-options': 'nosniff' };
    if (reply.filename !== undefined) headers['content-disposition'] = `attachment; filename="${reply.filename}"`;
    response.writeHead(reply.status ?? 200, headers).end(reply.text);
    return;
  }
  const [type, body] =
    'json' in reply
      ? ['application/json; charset=utf-8', JSON.stringify(reply.json)]
      : ['text/html; charset=utf-8', reply.page.text];
  response.writeHead(reply.status ?? 200, { 'content-type': type, 'x-content-type-options': 'nosniff' }).end(body);
}

function failure(error: unknown, api: boolean): Reply {
  if (!(error instanceof AppError)) console.error(error);
  const known = error instanceof AppError ? error : new AppError(500, 'internal_error', 'Something went wrong');
  const { status, code, message } = known;
  if (api) return { status, json: { error: { code, message } } };
  return { status, page: errorPage(status === 404 ? 'Not found' : 'That did not work', message) };
}

export function createApp(options: AppOptions): Server {
  const routes = [HEALTH, ...overviewRoutes, ...productRoutes, ...customerRoutes, ...orderRoutes, ...invoiceRoutes];

  const invoiceServiceUrl = options.invoiceServiceUrl ?? 'http://127.0.0.1:3100';

  return createServer(async (request, response) => {
    const path = (request.url ?? '/').split('?', 1)[0]!;
    const api = path.startsWith('/api/');
    // The URL constructor is not used here: it throws on a path such as //, outside the try below.
    const at = (request.url ?? '').indexOf('?');
    const query = new URLSearchParams(at < 0 ? '' : (request.url ?? '').slice(at + 1));
    try {
      const found = findRoute(routes, request.method ?? '', path);
      let fields = {};
      if (request.method === 'POST') {
        if (isForeign(request)) throw new AppError(403, 'foreign_origin', 'The request came from another site');
        fields = await readFields(request, api ? 'json' : 'form');
      }
      if (!found) throw notFound();
      send(
        response,
        await found.route.handle({ pool: options.pool, invoiceServiceUrl, id: found.id, fields, query }),
      );
    } catch (error) {
      send(response, failure(error, api));
    } finally {
      // Whatever is left of an unread body is thrown away.
      request.resume();
    }
  });
}
