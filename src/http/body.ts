import type { IncomingMessage } from 'node:http';
import { AppError, invalid } from './errors.js';
import type { Fields } from './input.js';

export const MAX_BODY_BYTES = 100 * 1024;

async function readBody(request: IncomingMessage): Promise<string> {
  const chunks: Buffer[] = [];
  let size = 0;
  // A body that is too large is still read to its end, so that the answer reaches the sender.
  for await (const chunk of request) {
    size += (chunk as Buffer).length;
    if (size <= MAX_BODY_BYTES) chunks.push(chunk as Buffer);
  }
  if (size > MAX_BODY_BYTES) throw new AppError(413, 'too_large', 'The request body is over 100 kB');
  return Buffer.concat(chunks).toString('utf8');
}

/** The fields of a JSON object or of a posted form. An empty body has no fields. */
export async function readFields(request: IncomingMessage, kind: 'json' | 'form'): Promise<Fields> {
  const body = await readBody(request);
  if (kind === 'form') return Object.fromEntries(new URLSearchParams(body));
  if (!body.trim()) return {};
  let value: unknown;
  try {
    value = JSON.parse(body);
  } catch {
    throw invalid('The body is not valid JSON');
  }
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw invalid('The body must be a JSON object');
  }
  return value as Fields;
}
