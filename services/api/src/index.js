import { loadConfig } from './config.js';
import { createLogger } from './lib/logger.js';
import { createDb, waitForDatabase } from './db/index.js';
import { createServices } from './container.js';
import { createApp } from './app.js';

async function main() {
  const config = loadConfig();
  const logger = createLogger({ level: config.logLevel });

  const db = createDb(config.databaseUrl, logger);
  await waitForDatabase(db, logger);

  const app = createApp({ config, logger, services: createServices({ db, config }) });
  const server = app.listen(config.port, () => {
    logger.info({ port: config.port, env: config.env }, 'API service listening');
  });

  // Graceful shutdown: stop accepting connections, finish in-flight requests, close the pool.
  const shutdown = (signal) => {
    logger.info({ signal }, 'Shutting down');
    server.close(async () => {
      await db.close();
      process.exit(0);
    });
    setTimeout(() => process.exit(1), 10_000).unref();
  };
  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}

main().catch((err) => {
  // eslint-disable-next-line no-console
  console.error('Fatal startup error:', err);
  process.exit(1);
});
