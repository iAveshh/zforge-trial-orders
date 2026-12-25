import fs from 'node:fs';
import { request as httpRequest } from 'node:http';
import { Writable } from 'node:stream';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createRequestLogger } from '../src/http/request-log.js';
import { startApp, type TestApp } from './helpers/app.js';

/** A writable stream that keeps each JSON line the logger writes to it. */
function memory() {
  const lines: Record<string, unknown>[] = [];
  const stream = new Writable({
    write(chunk, _encoding, done) {
      for (const line of chunk.toString().split('\n')) {
        if (line.length > 0) lines.push(JSON.parse(line) as Record<string, unknown>);
      }
      done();
    },
  });
  return { stream, lines };
}

const apps: TestApp[] = [];
afterEach(async () => {
  for (const app of apps.splice(0)) await app.stop();
});

/** An app whose request log is kept in memory. */
async function logged(options: { session?: boolean } = {}) {
  const { stream, lines } = memory();
  const app = await startApp({ logger: createRequestLogger(stream), ...options });
  apps.push(app);
  return { app, lines };
}

/** The log line is written when the response closes, which can be after the client has the answer. */
const settle = () => new Promise((done) => setTimeout(done, 100));

describe('the request log', () => {
  it('writes one line per request with the four fields and no query string', async () => {
    const { app, lines } = await logged();
    const response = await app.get('/api/me?token=query-secret');
    await settle();
    expect(response.status).toBe(200);
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatchObject({ method: 'GET', path: '/api/me', status: 200 });
    expect(Number.isInteger(lines[0]!.ms)).toBe(true);
    expect(JSON.stringify(lines)).not.toContain('query-secret');
  });

  it('writes no line for GET /health', async () => {
    const { app, lines } = await logged();
    await app.get('/health');
    await settle();
    expect(lines).toHaveLength(0);
  });

  it('leaves the cookie, a header and the body out of the line', async () => {
    const { app, lines } = await logged();
    await fetch(`${app.base}/api/sign-out`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', cookie: `session=${app.session}`, 'x-probe': 'header-secret' },
      body: JSON.stringify({ password: 'body-secret' }),
    });
    await settle();
    const text = JSON.stringify(lines);
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatchObject({ method: 'POST', path: '/api/sign-out' });
    expect(text).not.toContain('header-secret');
    expect(text).not.toContain('body-secret');
    expect(text).not.toContain(app.session!);
  });

  it('logs an unmatched URL as (unmatched) without its typed text', async () => {
    const { app, lines } = await logged();
    const response = await app.get('/typed-probe-xyz/abc');
    await settle();
    expect(response.status).toBe(404);
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatchObject({ path: '(unmatched)', status: 404 });
    expect(JSON.stringify(lines)).not.toContain('typed-probe');
  });

  it('logs an unusual method as (other)', async () => {
    const { app, lines } = await logged();
    await fetch(`${app.base}/health`, {
      method: 'PROPFIND',
      headers: { cookie: `session=${app.session}` },
      redirect: 'manual',
    });
    await settle();
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatchObject({ method: '(other)', path: '(unmatched)' });
  });

  it('logs an error response once with its status', async () => {
    const { app, lines } = await logged();
    const response = await app.get('/api/nothing-here-xyz');
    await settle();
    expect(response.status).toBe(404);
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatchObject({ status: 404 });
  });

  it('logs a foreign-origin POST once with its matched path', async () => {
    const { app, lines } = await logged();
    const response = await app.form('/api/sign-out', {}, { origin: 'https://other.example' });
    await settle();
    expect(response.status).toBe(403);
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatchObject({ method: 'POST', path: '/api/sign-out', status: 403 });
  });

  it('logs the real path of a matched route with an :id, not its pattern', async () => {
    const { app, lines } = await logged();
    await fetch(`${app.base}/api/orders/123/lines`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', cookie: `session=${app.session}` },
      body: '{}',
    });
    await settle();
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatchObject({ method: 'POST', path: '/api/orders/123/lines' });
    expect(JSON.stringify(lines)).not.toContain(':id');
  });

  it('logs an oversized body once with its matched path', async () => {
    const { app, lines } = await logged();
    const response = await app.post('/api/sign-out', `{"a":"${'x'.repeat(101 * 1024)}"}`);
    await settle();
    expect(response.status).toBe(413);
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatchObject({ path: '/api/sign-out', status: 413 });
  });

  it('logs a body of the wrong type once with its matched path', async () => {
    const { app, lines } = await logged();
    const response = await app.post('/api/sign-out', 'not json');
    await settle();
    expect(response.status).toBe(400);
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatchObject({ path: '/api/sign-out', status: 400 });
  });

  it('logs a request without a session once with its matched path', async () => {
    const { app, lines } = await logged({ session: false });
    const api = await app.get('/api/me');
    const page = await app.get('/orders');
    await settle();
    expect(api.status).toBe(401);
    expect(page.status).toBe(303);
    expect(lines).toHaveLength(2);
    expect(lines[0]).toMatchObject({ path: '/api/me', status: 401 });
    expect(lines[1]).toMatchObject({ path: '/orders', status: 303 });
  });

  it('logs a HEAD request with method HEAD and path (unmatched), also for /health', async () => {
    const { app, lines } = await logged();
    await fetch(`${app.base}/health`, {
      method: 'HEAD',
      headers: { cookie: `session=${app.session}` },
      redirect: 'manual',
    });
    await settle();
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatchObject({ method: 'HEAD', path: '(unmatched)' });
  });

  it('logs a client that aborts mid-request exactly once', async () => {
    const { app, lines } = await logged();
    const port = Number(new URL(app.base).port);
    await new Promise<void>((done) => {
      const request = httpRequest({
        host: '127.0.0.1',
        port,
        method: 'POST',
        path: '/api/sign-out',
        headers: { 'content-type': 'application/json', 'content-length': '500', cookie: `session=${app.session}` },
      });
      request.on('error', () => {});
      request.write('{"a":');
      setTimeout(() => {
        request.destroy();
        done();
      }, 100);
    });
    await settle();
    await settle();
    expect(lines.filter((line) => line.path === '/api/sign-out')).toHaveLength(1);
  });

  it('writes no request line to standard output when the test helper gives no logger', async () => {
    // pino writes to file descriptor 1 through fs (sonic-boom), not process.stdout, so spy on fs.
    const written: string[] = [];
    const record = (fd: unknown, chunk: unknown) => {
      if (fd === 1) written.push(String(chunk));
    };
    const spies = [
      vi.spyOn(fs, 'write').mockImplementation(((fd: number, chunk: unknown, ...rest: unknown[]) => {
        record(fd, chunk);
        const callback = rest.find((arg) => typeof arg === 'function') as ((...args: unknown[]) => void) | undefined;
        callback?.(null, 0, chunk);
      }) as unknown as typeof fs.write),
      vi.spyOn(fs, 'writeSync').mockImplementation(((fd: number, chunk: unknown) => {
        record(fd, chunk);
        return typeof chunk === 'string' ? Buffer.byteLength(chunk) : (chunk as Uint8Array).length;
      }) as unknown as typeof fs.writeSync),
    ];
    try {
      const app = await startApp();
      apps.push(app);
      await app.get('/api/me');
      await settle();
    } finally {
      for (const spy of spies) spy.mockRestore();
    }
    expect(written.filter((text) => text.includes('"msg":"request"'))).toHaveLength(0);
  });
});
