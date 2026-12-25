import { Writable } from 'node:stream';
import { describe, expect, it } from 'vitest';
import { createRequestLogger, formatRequestLine, logRequest } from '../src/http/request-log.js';

/** A writable stream that keeps each JSON line pino writes to it. */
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

describe('the request log line', () => {
  it('writes one info line with the four fields', () => {
    const { stream, lines } = memory();
    const logger = createRequestLogger(stream);
    logRequest(logger, { method: 'GET', path: '/orders', status: 200, ms: 12.4 });
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatchObject({ level: 30, method: 'GET', path: '/orders', status: 200, ms: 12 });
  });

  it('writes nothing else: no headers, cookies, bodies or query strings', () => {
    const { stream, lines } = memory();
    logRequest(createRequestLogger(stream), { method: 'POST', path: '/orders', status: 303, ms: 1 });
    expect(Object.keys(lines[0]!).sort()).toEqual(['hostname', 'level', 'method', 'ms', 'msg', 'path', 'pid', 'status', 'time'].sort());
  });

  it('rounds ms to a whole number', () => {
    expect(formatRequestLine({ method: 'GET', path: '/', status: 200, ms: 0.4 }).ms).toBe(0);
    expect(formatRequestLine({ method: 'GET', path: '/', status: 200, ms: 12.5 }).ms).toBe(13);
  });

  it('keeps the seven standard methods', () => {
    for (const method of ['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS']) {
      expect(formatRequestLine({ method, path: '/', status: 200, ms: 1 }).method).toBe(method);
    }
  });

  it('maps a non-standard method to (other)', () => {
    expect(formatRequestLine({ method: 'PROPFIND', path: '/', status: 405, ms: 1 }).method).toBe('(other)');
  });

  it('logs (unmatched) as the path when no route matched', () => {
    expect(formatRequestLine({ method: 'GET', path: undefined, status: 404, ms: 1 }).path).toBe('(unmatched)');
  });

  it('keeps the matched path when a route matched', () => {
    expect(formatRequestLine({ method: 'GET', path: '/orders/:id', status: 200, ms: 1 }).path).toBe('/orders/:id');
  });
});
