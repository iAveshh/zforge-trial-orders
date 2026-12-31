import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type pino from 'pino';
import type pg from 'pg';
import type { QueryConfig } from 'pg';
import { isCustomer, isOpen, viewerStore, type ViewerAccount } from './accounts/access.js';
import { accountRoutes } from './accounts/routes.js';
import { readSessionCookie } from './accounts/cookie.js';
import { findSessionAccount } from './accounts/store.js';
import { customerRoutes } from './customers/routes.js';
import { emailRoutes } from './emails/routes.js';
import { readFields } from './http/body.js';
import { AppError, notFound } from './http/errors.js';
import { createRequestLogger, logRequest } from './http/request-log.js';
import { findRoute, type Reply, type Route } from './http/router.js';
import { invoiceRoutes } from './invoices/routes.js';
import { orderRoutes } from './orders/routes.js';
import { priceListRoutes } from './price-lists/routes.js';
import { productRoutes } from './products/routes.js';
import { reportRoutes } from './reports/routes.js';
import { returnRoutes } from './returns/routes.js';
import { transferRoutes } from './transfers/routes.js';
import { warehouseRoutes } from './warehouses/routes.js';
import { errorPage } from './web/layout.js';
import { overviewRoutes } from './web/overview.js';

export interface AppOptions {
  pool: pg.Pool;
  invoiceServiceUrl?: string;
  /** Where the request log goes. Default: one info line per request on standard output. */
  logger?: pino.Logger;
}

const CHECK_TIMEOUT_MS = 2000;

/** The database answers a SELECT 1 within the timeout. */
async function databaseUp(pool: pg.Pool): Promise<'ok' | 'down'> {
  const query: QueryConfig & { query_timeout: number } = { text: 'SELECT 1', query_timeout: CHECK_TIMEOUT_MS };
  let timer: NodeJS.Timeout | undefined;
  try {
    await Promise.race([
      pool.query(query),
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error('the database check timed out')), CHECK_TIMEOUT_MS);
      }),
    ]);
    return 'ok';
  } catch (error) {
    console.error('health: database check failed', error);
    return 'down';
  } finally {
    clearTimeout(timer);
  }
}

/** Only a 200 whose body is exactly { "status": "ok" } counts as up. */
async function invoiceServiceUp(url: string): Promise<'ok' | 'down'> {
  try {
    const response = await fetch(`${url}/health`, { signal: AbortSignal.timeout(CHECK_TIMEOUT_MS) });
    if (response.status !== 200) {
      await response.body?.cancel();
      return 'down';
    }
    const body: unknown = await response.json();
    const exact =
      typeof body === 'object' &&
      body !== null &&
      Object.keys(body).length === 1 &&
      Reflect.get(body, 'status') === 'ok';
    return exact ? 'ok' : 'down';
  } catch (error) {
    console.error('health: invoice service check failed', error);
    return 'down';
  }
}

const HEALTH: Route = {
  method: 'GET',
  path: '/health',
  handle: async ({ pool, invoiceServiceUrl }) => {
    const [database, invoiceService] = await Promise.all([databaseUp(pool), invoiceServiceUp(invoiceServiceUrl)]);
    const allOk = database === 'ok' && invoiceService === 'ok';
    return { status: allOk ? 200 : 503, json: { status: allOk ? 'ok' : 'down', database, invoiceService } };
  },
};

/** A browser sends Origin with every POST and PUT. One from another site is refused. */
function isForeign(request: IncomingMessage): boolean {
  const origin = request.headers.origin;
  if (origin === undefined) return false;
  return !URL.canParse(origin) || new URL(origin).host !== request.headers.host;
}

function send(response: ServerResponse, reply: Reply): void {
  const extra = reply.headers ?? {};
  if ('redirect' in reply) {
    response.writeHead(303, { ...extra, location: reply.redirect }).end();
    return;
  }
  if ('empty' in reply) {
    response.writeHead(204, { ...extra }).end();
    return;
  }
  if ('text' in reply) {
    // The filename comes from code, never from a request.
    const headers: Record<string, string | string[]> = {
      ...extra,
      'content-type': reply.contentType,
      'x-content-type-options': 'nosniff',
    };
    if (reply.filename !== undefined) headers['content-disposition'] = `attachment; filename="${reply.filename}"`;
    response.writeHead(reply.status ?? 200, headers).end(reply.text);
    return;
  }
  const [type, body] =
    'json' in reply
      ? ['application/json; charset=utf-8', JSON.stringify(reply.json)]
      : ['text/html; charset=utf-8', reply.page.text];
  response
    .writeHead(reply.status ?? 200, { ...extra, 'content-type': type, 'x-content-type-options': 'nosniff' })
    .end(body);
}

function failure(error: unknown, api: boolean): Reply {
  if (!(error instanceof AppError)) console.error(error);
  const known = error instanceof AppError ? error : new AppError(500, 'internal_error', 'Something went wrong');
  const { status, code, message } = known;
  if (api) return { status, json: { error: { code, message } } };
  return { status, page: errorPage(status === 404 ? 'Not found' : 'That did not work', message, code) };
}

/** Every route the app answers, in the order they are tried. The tests enumerate this same list. */
export function buildRoutes(): Route[] {
  return [
    HEALTH,
    ...overviewRoutes,
    ...productRoutes,
    ...customerRoutes,
    ...warehouseRoutes,
    ...transferRoutes,
    ...reportRoutes,
    ...priceListRoutes,
    ...orderRoutes,
    ...returnRoutes,
    ...invoiceRoutes,
    ...emailRoutes,
    ...accountRoutes,
  ];
}

/** A request carries a body when it names a length above 0 or a transfer encoding. */
function carriesBody(request: IncomingMessage): boolean {
  return Number(request.headers['content-length'] ?? 0) > 0 || request.headers['transfer-encoding'] !== undefined;
}

async function accountOf(pool: pg.Pool, session: string | undefined): Promise<ViewerAccount | undefined> {
  return session === undefined ? undefined : findSessionAccount(pool, session);
}

export function createApp(options: AppOptions): Server {
  const routes = buildRoutes();
  const invoiceServiceUrl = options.invoiceServiceUrl ?? 'http://127.0.0.1:3100';
  const logger = options.logger ?? createRequestLogger();

  return createServer(async (request, response) => {
    const started = performance.now();
    const method = request.method ?? '';
    const path = (request.url ?? '/').split('?', 1)[0]!;
    const api = path.startsWith('/api/');
    // The URL constructor is not used here: it throws on a path such as //, outside the try below.
    const at = (request.url ?? '').indexOf('?');
    const query = new URLSearchParams(at < 0 ? '' : (request.url ?? '').slice(at + 1));
    const session = readSessionCookie(request.headers.cookie);
    const open = isOpen(method, path);
    // Routed once, before any check, so the request log names the route whatever answers the request.
    const found = findRoute(routes, method, path);
    // Logged once, when the response closes. The health check is not logged.
    response.on('close', () => {
      if (method === 'GET' && path === '/health') return;
      logRequest(logger, {
        method,
        // The real path, not the route pattern: only a matched path is logged, and its :id holds a positive whole number.
        path: found ? path : undefined,
        status: response.statusCode,
        ms: performance.now() - started,
      });
    });
    let account: ViewerAccount | undefined;
    // Set once the session lookup has run, so the error path never looks the same session up twice.
    let looked = false;
    try {
      if ((method === 'POST' || method === 'PUT') && isForeign(request)) {
        throw new AppError(403, 'foreign_origin', 'The request came from another site');
      }
      // The body checks run for every caller and every method, before the session check.
      const fields = carriesBody(request) ? await readFields(request, api ? 'json' : 'form') : {};
      // An open route does no session lookup; every other request gets one.
      if (!open) {
        looked = true;
        account = await accountOf(options.pool, session);
      }
      if (!open && account === undefined) {
        if (api) throw new AppError(401, 'sign_in_required', 'Sign in first');
        send(response, { redirect: '/sign-in' });
        return;
      }
      if (!found) {
        if (isCustomer(account)) throw new AppError(403, 'not_allowed', 'Not allowed for a customer account');
        throw notFound();
      }
      if (isCustomer(account) && found.route.customerAllowed !== true) {
        throw new AppError(403, 'not_allowed', 'Not allowed for a customer account');
      }
      const viewer = account;
      await viewerStore.run(viewer, async () =>
        send(
          response,
          await found.route.handle({
            pool: options.pool,
            invoiceServiceUrl,
            id: found.id,
            fields,
            query,
            session,
            account: viewer,
          }),
        ),
      );
    } catch (error) {
      // An error page follows the viewer's navigation. A failure before the lookup (a foreign origin or a body
      // that is refused) still shows the customer view; if the lookup already ran, it is not repeated.
      if (!looked && !open && session !== undefined) {
        account = await accountOf(options.pool, session).catch(() => undefined);
      }
      await viewerStore.run(account, async () => send(response, failure(error, api)));
    } finally {
      // Whatever is left of an unread body is thrown away.
      request.resume();
    }
  });
}
