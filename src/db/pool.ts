import pg from 'pg';

const INT8 = 20;
const DATE = 1082;

// Amounts and counts fit a JavaScript number; a date stays the text YYYY-MM-DD, without a time zone.
pg.types.setTypeParser(INT8, (text) => {
  const value = Number(text);
  if (!Number.isSafeInteger(value)) throw new Error(`Number out of range: ${text}`);
  return value;
});
pg.types.setTypeParser(DATE, (text) => text);

export function createPool(url: string): pg.Pool {
  const pool = new pg.Pool({ connectionString: url });
  // An idle connection that the server closes must not end the process.
  pool.on('error', (error) => console.error(`database connection lost: ${error.message}`));
  return pool;
}

/** Runs the work in one transaction: committed when it returns, rolled back when it throws. */
export async function inTransaction<T>(pool: pg.Pool, work: (client: pg.PoolClient) => Promise<T>): Promise<T> {
  const client = await pool.connect();
  let broken = false;
  try {
    await client.query('BEGIN');
    const result = await work(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    // A connection that cannot roll back is thrown away, not reused.
    await client.query('ROLLBACK').catch(() => (broken = true));
    throw error;
  } finally {
    client.release(broken);
  }
}
