import { createHash, randomBytes } from 'node:crypto';
import pg from 'pg';
import { AppError, conflict, invalid } from '../http/errors.js';

const { DatabaseError } = pg;

export const SESSION_DAYS = 30;

export type Role = 'admin' | 'staff' | 'customer';

export interface Account {
  id: number;
  email: string;
  passwordHash: string;
  role: Role;
  customerId: number | null;
  active: boolean;
}

/** An account as the admin page shows it: no password hash. */
export interface AccountRow {
  id: number;
  email: string;
  role: Role;
  customerId: number | null;
  active: boolean;
}

/** The one sign-in refusal. Every failure gives this same error, so nothing tells the caller which check failed. */
export const wrongCredentials = () => new AppError(401, 'wrong_credentials', 'The email or password is wrong');

/** The SHA-256 of a session token, in lower-case hex. Only the hash is stored. */
const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');

/**
 * Stores the account and returns its id. The email is stored trimmed and lower-cased.
 * A second account with the same email, in any letter case, is refused with email_taken.
 * A customer id that names no customer is refused with invalid_input.
 */
export async function createAccount(
  pool: pg.Pool | pg.PoolClient,
  email: string,
  passwordHash: string,
  role: Role,
  customerId: number | null,
): Promise<number> {
  try {
    const { rows } = await pool.query<{ id: number }>(
      'INSERT INTO accounts (email, password_hash, role, customer_id) VALUES ($1, $2, $3, $4) RETURNING id',
      [email.trim().toLowerCase(), passwordHash, role, customerId],
    );
    return rows[0]!.id;
  } catch (error) {
    // The unique index on lower(email) is the guard: a clash in any letter case is refused here, race or not.
    if (isConstraintError(error, '23505', 'accounts_email_lower_key')) {
      throw conflict('email_taken', 'That email is already in use');
    }
    // A customer removed between the check and the insert is refused the same way as an unknown one.
    if (isConstraintError(error, '23503', 'accounts_customer_id_fkey')) {
      throw invalid('That customer does not exist');
    }
    throw error;
  }
}

function isConstraintError(error: unknown, code: string, constraint: string): boolean {
  return error instanceof DatabaseError && error.code === code && error.constraint === constraint;
}

/** The account with this email, ignoring letter case and surrounding spaces, or undefined. */
export async function findAccountByEmail(pool: pg.Pool, email: string): Promise<Account | undefined> {
  const { rows } = await pool.query<{
    id: number;
    email: string;
    password_hash: string;
    role: Role;
    customer_id: number | null;
    active: boolean;
  }>(
    'SELECT id, email, password_hash, role, customer_id, active FROM accounts WHERE lower(email) = lower($1)',
    [email.trim()],
  );
  const row = rows[0];
  return (
    row && {
      id: row.id,
      email: row.email,
      passwordHash: row.password_hash,
      role: row.role,
      customerId: row.customer_id,
      active: row.active,
    }
  );
}

/**
 * Creates a session and returns its token. Only the token's hash is stored.
 * The insert takes a share lock on the account row, so a switch-off that is under way is waited for: the session
 * is refused with wrong_credentials when the account is off at that point, and no session row is written.
 */
export async function createSession(pool: pg.Pool, accountId: number): Promise<string> {
  const token = randomBytes(32).toString('base64url');
  const result = await pool.query(
    `INSERT INTO sessions (token_hash, account_id, expires_at)
     SELECT $1, id, now() + make_interval(days => $3) FROM accounts WHERE id = $2 AND active FOR SHARE`,
    [hashToken(token), accountId, SESSION_DAYS],
  );
  if (result.rowCount === 0) throw wrongCredentials();
  return token;
}

/** The account of a live session of an active account, or undefined for an unknown, expired or switched-off one. */
export async function findSessionAccount(
  pool: pg.Pool,
  token: string,
): Promise<Omit<Account, 'passwordHash'> | undefined> {
  const { rows } = await pool.query<{ id: number; email: string; role: Role; customer_id: number | null; active: boolean }>(
    `SELECT accounts.id, accounts.email, accounts.role, accounts.customer_id, accounts.active
       FROM sessions JOIN accounts ON accounts.id = sessions.account_id
      WHERE sessions.token_hash = $1 AND sessions.expires_at > now() AND accounts.active`,
    [hashToken(token)],
  );
  const row = rows[0];
  return (
    row && { id: row.id, email: row.email, role: row.role, customerId: row.customer_id, active: row.active }
  );
}

/** Every account, for the admin page, ordered by email. The password hash is never selected. */
export async function listAccounts(pool: pg.Pool): Promise<AccountRow[]> {
  const { rows } = await pool.query<{ id: number; email: string; role: Role; customer_id: number | null; active: boolean }>(
    'SELECT id, email, role, customer_id, active FROM accounts ORDER BY lower(email)',
  );
  return rows.map((row) => ({ id: row.id, email: row.email, role: row.role, customerId: row.customer_id, active: row.active }));
}

/** Removes every session of the account. */
export async function deleteSessionsOf(client: pg.Pool | pg.PoolClient, accountId: number): Promise<void> {
  await client.query('DELETE FROM sessions WHERE account_id = $1', [accountId]);
}

/** Removes the session of this token. An unknown token does nothing. */
export async function deleteSession(pool: pg.Pool, token: string): Promise<void> {
  await pool.query('DELETE FROM sessions WHERE token_hash = $1', [hashToken(token)]);
}
