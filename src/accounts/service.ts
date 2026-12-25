import type pg from 'pg';
import { inTransaction } from '../db/pool.js';
import { AppError, invalid, notFound } from '../http/errors.js';
import { MAX_ID, type Fields } from '../http/input.js';
import { dummyHash, hashPassword, verifyPassword } from './passwords.js';
import {
  createAccount,
  createSession,
  deleteSessionsOf,
  findAccountByEmail,
  wrongCredentials,
  type Account,
  type Role,
} from './store.js';

const EMAIL_MAX = 254;
const PASSWORD_MAX = 1024;
// Any number will do; each only has to differ from the others and from the migration lock in src/db/migrate.ts.
const ACCOUNTS_LOCK = 7_316_205;
// Taken first by every switch, so the switches run one at a time and never wait on each other's row locks in another order.
const SWITCH_LOCK = 7_316_206;
const ROLES: readonly string[] = ['admin', 'staff', 'customer'];
// The rows of the active admins, locked in id order before any switch. Its text is checked by the tests.
const ACTIVE_ADMINS_LOCK = "SELECT id FROM accounts WHERE role = 'admin' AND active ORDER BY id FOR UPDATE";

/** The signed-in account of a request, without its password hash. */
export type SessionAccount = Omit<Account, 'passwordHash'>;

export interface CreatedAccount {
  id: number;
  email: string;
  role: Role;
  customerId: number | null;
}

/** Each limit is counted in characters (code points), as a person reads them. */
export function wellFormed(address: string, password: unknown): password is string {
  return (
    address !== '' &&
    [...address].length <= EMAIL_MAX &&
    !address.includes('\u0000') &&
    typeof password === 'string' &&
    password !== '' &&
    [...password].length <= PASSWORD_MAX
  );
}

/**
 * Checks the email and password and returns a session token. Every failure gives the same error.
 * The log line never holds the email, the password or the token.
 */
export async function signIn(pool: pg.Pool, email: unknown, password: unknown): Promise<string> {
  const address = typeof email === 'string' ? email.trim() : '';
  if (!wellFormed(address, password)) {
    console.log('wrong credentials');
    throw wrongCredentials();
  }
  const account = await findAccountByEmail(pool, address);
  // An unknown email is checked against a dummy hash, so that the answer takes as long as a wrong password.
  const matches = await verifyPassword(password, account?.passwordHash ?? (await dummyHash()));
  if (!account || !matches || !account.active) {
    console.log('wrong credentials');
    throw wrongCredentials();
  }
  let token: string;
  try {
    token = await createSession(pool, account.id);
  } catch (error) {
    // The account was switched off after the check above: createSession refuses it, and the log says the same as any refusal.
    if (error instanceof AppError && error.code === 'wrong_credentials') console.log('wrong credentials');
    throw error;
  }
  console.log('signed in');
  return token;
}

/**
 * Switches an account on or off, for the signed-in caller, who must be an active admin. A switch-off also
 * removes the account's sessions, in the same transaction. Every switch first takes SWITCH_LOCK, then locks the
 * rows of the active admins, in id order, and checks the caller is still one of them; so two admins cannot switch
 * each other off at the same time, and a caller who lost the role or was switched off meanwhile is refused.
 */
export async function setAccountActive(
  pool: pg.Pool,
  caller: SessionAccount | undefined,
  id: number,
  active: boolean,
): Promise<{ id: number; active: boolean }> {
  return inTransaction(pool, async (client) => {
    await client.query('SELECT pg_advisory_xact_lock($1)', [SWITCH_LOCK]);
    if (caller === undefined) throw new AppError(401, 'sign_in_required', 'Sign in first');
    if (caller.role !== 'admin') throw new AppError(403, 'not_allowed', 'Only an admin can switch an account');
    if (id === caller.id) throw new AppError(403, 'not_allowed', 'An admin cannot switch their own account on or off');
    const { rows: admins } = await client.query<{ id: number }>(ACTIVE_ADMINS_LOCK);
    if (!admins.some((row) => row.id === caller.id)) {
      throw new AppError(403, 'not_allowed', 'Only an admin can switch an account');
    }
    const { rows: target } = await client.query('SELECT id FROM accounts WHERE id = $1 FOR UPDATE', [id]);
    if (target.length === 0) throw notFound('Account');
    await client.query('UPDATE accounts SET active = $2 WHERE id = $1', [id, active]);
    if (!active) await deleteSessionsOf(client, id);
    return { id, active };
  });
}

/**
 * The customer id of a new account. A customer account needs a customer that exists; an admin or staff
 * account has none, so a missing or null value is accepted and anything else is refused.
 */
async function customerIdFor(pool: pg.Pool, role: Role, value: unknown): Promise<number | null> {
  if (role !== 'customer') {
    if (value === undefined || value === null) return null;
    throw invalid('Only a customer account can name a customer');
  }
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 1 || value > MAX_ID) {
    throw invalid('A customer account needs the id of a customer');
  }
  const { rows } = await pool.query('SELECT 1 FROM customers WHERE id = $1', [value]);
  if (rows.length === 0) throw invalid('That customer does not exist');
  return value;
}

/**
 * Adds an account on behalf of the signed-in caller. Only an admin may. The rules live here, so every caller
 * gets the same answers. A refusal creates nothing. The password and its hash are never logged or returned.
 */
export async function createAccountAs(
  pool: pg.Pool,
  caller: SessionAccount | undefined,
  fields: Fields,
): Promise<CreatedAccount> {
  if (caller === undefined) throw new AppError(401, 'sign_in_required', 'Sign in first');
  if (caller.role !== 'admin') throw new AppError(403, 'not_allowed', 'Only an admin can add an account');
  const role = fields.role;
  if (typeof role !== 'string' || !ROLES.includes(role)) {
    throw invalid('Role must be admin, staff or customer');
  }
  const accountRole = role as Role;
  const customerId = await customerIdFor(pool, accountRole, fields.customerId);
  const email = typeof fields.email === 'string' ? fields.email.trim() : '';
  const password = fields.password;
  if (!wellFormed(email, password)) throw invalid('The email or password is missing or too long');
  const hash = await hashPassword(password);
  const id = await inTransaction(pool, async (client) => {
    // The caller's row is share-locked until the insert commits. A switch-off of the caller takes its row lock
    // first, so it either waits for this insert or is seen here: an admin switched off while the password was
    // being hashed creates nothing.
    const { rows } = await client.query(
      "SELECT id FROM accounts WHERE id = $1 AND role = 'admin' AND active FOR SHARE",
      [caller.id],
    );
    if (rows.length === 0) throw new AppError(403, 'not_allowed', 'Only an admin can add an account');
    return createAccount(client, email, hash, accountRole, customerId);
  });
  return { id, email: email.toLowerCase(), role: accountRole, customerId };
}

/** The first problem with the settings, as a log line that names the setting and never its value; or undefined. */
function settingProblem(email: string, password: string): string | undefined {
  if (email.includes('\u0000')) return 'ADMIN_EMAIL contains a zero byte; no first account is created';
  if ([...email].length > EMAIL_MAX) return `ADMIN_EMAIL is longer than ${EMAIL_MAX} characters; no first account is created`;
  if ([...password].length > PASSWORD_MAX) {
    return `ADMIN_PASSWORD is longer than ${PASSWORD_MAX} characters; no first account is created`;
  }
  return undefined;
}

/**
 * Creates the first account from ADMIN_EMAIL and ADMIN_PASSWORD when no account exists.
 * A start that runs twice at once creates one account: the lock is taken inside the transaction.
 */
export async function ensureFirstAccount(pool: pg.Pool, env: Record<string, string | undefined>): Promise<void> {
  const email = (env.ADMIN_EMAIL ?? '').trim();
  const password = env.ADMIN_PASSWORD ?? '';
  if (email === '' && password === '') return;
  if (email === '' || password === '') {
    console.log(`${email === '' ? 'ADMIN_EMAIL' : 'ADMIN_PASSWORD'} is not set; no first account is created`);
    return;
  }
  const problem = settingProblem(email, password);
  if (problem) {
    console.log(problem);
    return;
  }
  const hash = await hashPassword(password);
  const created = await inTransaction(pool, async (client) => {
    await client.query('SELECT pg_advisory_xact_lock($1)', [ACCOUNTS_LOCK]);
    const { rows } = await client.query<{ exists: boolean }>('SELECT EXISTS (SELECT 1 FROM accounts) AS exists');
    if (rows[0]!.exists) return false;
    await createAccount(client, email, hash, 'admin', null);
    return true;
  });
  console.log(created ? 'first account created' : 'accounts exist; first account not created');
}
