import type pg from 'pg';
import { inTransaction } from '../db/pool.js';
import { AppError } from '../http/errors.js';
import { dummyHash, hashPassword, verifyPassword } from './passwords.js';
import { createAccount, createSession, findAccountByEmail } from './store.js';

const EMAIL_MAX = 254;
const PASSWORD_MAX = 1024;
// Any number will do; it only has to differ from the migration lock in src/db/migrate.ts.
const ACCOUNTS_LOCK = 7_316_205;

const wrongCredentials = () => new AppError(401, 'wrong_credentials', 'The email or password is wrong');

/** Each limit is counted in characters (code points), as a person reads them. */
function wellFormed(address: string, password: unknown): password is string {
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
  if (!account || !matches) {
    console.log('wrong credentials');
    throw wrongCredentials();
  }
  const token = await createSession(pool, account.id);
  console.log('signed in');
  return token;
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
