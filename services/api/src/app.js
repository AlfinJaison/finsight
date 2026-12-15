import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import rateLimit from 'express-rate-limit';
import { pinoHttp } from 'pino-http';
import { randomUUID } from 'node:crypto';

import { authenticate } from './middleware/auth.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { authRoutes } from './modules/auth/auth.routes.js';
import { accountsRoutes } from './modules/accounts/accounts.routes.js';
import { transfersRoutes } from './modules/transfers/transfers.routes.js';
import { insightsRoutes } from './modules/insights/insights.routes.js';

/**
 * Build the Express application. Pure function of its dependencies, so tests
 * can pass in-memory services without a database.
 *
 * @param {{ config: import('./config.js').AppConfig, logger: import('pino').Logger,
 *           services: { authService: object, accountsService: object,
 *                       transfersService: object, insightsService: object,
 *                       healthCheck: () => Promise<void> } }} deps
 */
export function createApp({ config, logger, services }) {
  const app = express();
  const requireAuth = authenticate(config.jwt);

  app.disable('x-powered-by');
  app.set('trust proxy', 1); // behind nginx

  app.use(
    pinoHttp({
      logger,
      genReqId: (req, res) => {
        const id = req.headers['x-request-id'] || randomUUID();
        res.setHeader('x-request-id', id);
        return id;
      },
      autoLogging: { ignore: (req) => req.url.startsWith('/health') },
    }),
  );
  app.use(helmet());
  app.use(cors({ origin: config.corsOrigin }));
  app.use(express.json({ limit: '100kb' }));

  // --- Health (unauthenticated, used by Docker / orchestrators) ---
  app.get('/health', (_req, res) => res.json({ status: 'ok', service: 'api' }));
  app.get('/health/ready', async (_req, res) => {
    try {
      await services.healthCheck();
      res.json({ status: 'ready' });
    } catch {
      res.status(503).json({ status: 'unavailable' });
    }
  });

  // --- API v1 ---
  const api = express.Router();
  api.use(
    rateLimit({ windowMs: 60_000, limit: 300, standardHeaders: 'draft-7', legacyHeaders: false }),
  );
  api.use('/auth', authRoutes({ authService: services.authService, authenticate: requireAuth }));
  api.use('/accounts', requireAuth, accountsRoutes(services));
  api.use('/transfers', requireAuth, transfersRoutes(services));
  api.use('/insights', requireAuth, insightsRoutes(services));
  app.use('/api', api);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
