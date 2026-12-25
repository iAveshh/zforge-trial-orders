import { createHash, randomBytes } from 'node:crypto';
import type pg from 'pg';

export const SESSION_DAYS = 30;

export interface Account {
  id: number;
  email: string;
  passwordHash: string;
}

/** The SHA-256 of a session token, in lower-case hex. Only the hash is stored. */
const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');

/** Stores the account and returns its id. The email is stored trimmed and lower-cased. */
export async function createAccount(pool: pg.Pool | pg.PoolClient, email: string, passwordHash: string): Promise<number> {
  const { rows } = await pool.query<{ id: number }>(
    'INSERT INTO accounts (email, password_hash) VALUES ($1, $2) RETURNING id',
    [email.trim().toLowerCase(), passwordHash],
  );
  return rows[0]!.id;
}

/** The account with this email, ignoring letter case and surrounding spaces, or undefined. */
export async function findAccountByEmail(pool: pg.Pool, email: string): Promise<Account | undefined> {
  const { rows } = await pool.query<{ id: number; email: string; password_hash: string }>(
    'SELECT id, email, password_hash FROM accounts WHERE lower(email) = lower($1)',
    [email.trim()],
  );
  const row = rows[0];
  return row && { id: row.id, email: row.email, passwordHash: row.password_hash };
}

/** Creates a session and returns its token. Only the token's hash is stored. */
export async function createSession(pool: pg.Pool, accountId: number): Promise<string> {
  const token = randomBytes(32).toString('base64url');
  await pool.query(
    'INSERT INTO sessions (token_hash, account_id, expires_at) VALUES ($1, $2, now() + make_interval(days => $3))',
    [hashToken(token), accountId, SESSION_DAYS],
  );
  return token;
}

/** The account of a live session, or undefined for an unknown or expired token. */
export async function findSessionAccount(pool: pg.Pool, token: string): Promise<Omit<Account, 'passwordHash'> | undefined> {
  const { rows } = await pool.query<{ id: number; email: string }>(
    `SELECT accounts.id, accounts.email
       FROM sessions JOIN accounts ON accounts.id = sessions.account_id
      WHERE sessions.token_hash = $1 AND sessions.expires_at > now()`,
    [hashToken(token)],
  );
  const row = rows[0];
  return row && { id: row.id, email: row.email };
}

/** Removes the session of this token. An unknown token does nothing. */
export async function deleteSession(pool: pg.Pool, token: string): Promise<void> {
  await pool.query('DELETE FROM sessions WHERE token_hash = $1', [hashToken(token)]);
}
