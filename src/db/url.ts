/** The database address from the environment. */
export function databaseUrl(env: NodeJS.ProcessEnv = process.env): string {
  const url = env.DATABASE_URL || env.ZFORGE_DB_URL;
  if (!url) {
    throw new Error('No database address: set DATABASE_URL (or ZFORGE_DB_URL) to a Postgres server.');
  }
  return url;
}
