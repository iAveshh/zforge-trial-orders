import pino from 'pino';

/** The methods the log names. Any other method is logged as (other). */
const STANDARD_METHODS = new Set(['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS']);

export interface RequestRecord {
  method: string;
  /** The matched route path, or undefined when no route matched. */
  path: string | undefined;
  status: number;
  /** Milliseconds from the start of the request. */
  ms: number;
}

export interface RequestLine {
  method: string;
  path: string;
  status: number;
  ms: number;
}

/** Only the four fields. No header, cookie, body, query string or typed URL text reaches the line. */
export function formatRequestLine(record: RequestRecord): RequestLine {
  return {
    method: STANDARD_METHODS.has(record.method) ? record.method : '(other)',
    path: record.path ?? '(unmatched)',
    status: record.status,
    ms: Math.round(record.ms),
  };
}

/** One info-level logger. Without a destination it writes to standard output. */
export function createRequestLogger(destination?: pino.DestinationStream): pino.Logger {
  return destination === undefined ? pino({ level: 'info' }) : pino({ level: 'info' }, destination);
}

export function logRequest(logger: pino.Logger, record: RequestRecord): void {
  logger.info(formatRequestLine(record), 'request');
}
