import { randomBytes, scrypt as scryptCallback, timingSafeEqual } from 'node:crypto';

const N = 16384;
const R = 8;
const P = 5;
const KEY_LENGTH = 64;
const SALT_LENGTH = 16;
const MAX_MEMORY = 64 * 1024 * 1024;

function derive(password: string, salt: Buffer, keyLength: number, n: number, r: number, p: number): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scryptCallback(password, salt, keyLength, { N: n, r, p, maxmem: MAX_MEMORY }, (error, key) =>
      error ? reject(error) : resolve(key),
    );
  });
}

/** A stored string: scrypt$N=<n>$r=<r>$p=<p>$<salt base64>$<key base64>. */
export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(SALT_LENGTH);
  const key = await derive(password, salt, KEY_LENGTH, N, R, P);
  return `scrypt$N=${N}$r=${R}$p=${P}$${salt.toString('base64')}$${key.toString('base64')}`;
}

function parameter(text: string | undefined, name: string): number | undefined {
  const match = text === undefined ? null : new RegExp(`^${name}=(\\d+)$`).exec(text);
  return match ? Number(match[1]) : undefined;
}

/** True only when the password matches the stored string. A malformed string gives false, never an error. */
export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const parts = stored.split('$');
  if (parts.length !== 6 || parts[0] !== 'scrypt') return false;
  const n = parameter(parts[1], 'N');
  const r = parameter(parts[2], 'r');
  const p = parameter(parts[3], 'p');
  const salt = Buffer.from(parts[4] ?? '', 'base64');
  const expected = Buffer.from(parts[5] ?? '', 'base64');
  if (!n || !r || !p || expected.length === 0) return false;
  let key: Buffer;
  try {
    key = await derive(password, salt, expected.length, n, r, p);
  } catch {
    // Parameters that scrypt refuses are a malformed string.
    return false;
  }
  return key.length === expected.length && timingSafeEqual(key, expected);
}

let dummy: Promise<string> | undefined;

/** A stored string nobody knows the password of; checked when an email has no account, so that the answer takes as long. */
export function dummyHash(): Promise<string> {
  dummy ??= hashPassword(randomBytes(32).toString('base64url'));
  return dummy;
}
