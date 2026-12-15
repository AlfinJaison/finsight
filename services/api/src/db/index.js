import pg from 'pg';

/**
 * Thin wrapper around a pg Pool.
 *
 * Repositories accept any object with a `query(text, params)` method, so the
 * same function works with the pool or with a client inside a transaction.
 *
 * @param {string} connectionString
 * @param {import('pino').Logger} logger
 */
export function createDb(connectionString, logger) {
  const pool = new pg.Pool({ connectionString, max: 10, idleTimeoutMillis: 30_000 });

  pool.on('error', (err) => logger.error({ err }, 'Unexpected error on idle PostgreSQL client'));

  return {
    pool,

    /** @type {(text: string, params?: unknown[]) => Promise<pg.QueryResult>} */
    query: (text, params) => pool.query(text, params),

    /**
     * Run `work` inside BEGIN/COMMIT, rolling back on any error.
     * @template T
     * @param {(client: pg.PoolClient) => Promise<T>} work
     * @returns {Promise<T>}
     */
    async transaction(work) {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const result = await work(client);
        await client.query('COMMIT');
        return result;
      } catch (err) {
        await client.query('ROLLBACK').catch(() => {});
        throw err;
      } finally {
        client.release();
      }
    },

    close: () => pool.end(),
  };
}

/**
 * Wait until PostgreSQL accepts connections. Useful when containers start in parallel.
 * @param {{ query: Function }} db
 * @param {import('pino').Logger} logger
 */
export async function waitForDatabase(db, logger, { retries = 30, delayMs = 1000 } = {}) {
  for (let attempt = 1; attempt <= retries; attempt += 1) {
    try {
      await db.query('SELECT 1');
      return;
    } catch (err) {
      logger.warn({ attempt, err: err.message }, 'Database not ready, retrying');
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }
  throw new Error('Database did not become ready in time');
}
