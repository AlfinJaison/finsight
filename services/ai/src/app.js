import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import { pinoHttp } from 'pino-http';
import { randomUUID } from 'node:crypto';

import { authenticate, requireRole } from './middleware/auth.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { assistantRoutes } from './modules/assistant/assistant.routes.js';
import { knowledgeRoutes } from './modules/knowledge/knowledge.routes.js';

/**
 * @param {{ config: import('./config.js').AiConfig, logger: import('pino').Logger,
 *           provider: import('./providers/index.js').AiProvider,
 *           services: { assistantService: object, knowledgeService: object,
 *                       healthCheck: () => Promise<void> } }} deps
 */
export function createApp({ config, logger, provider, services }) {
  const app = express();
  const requireAuth = authenticate(config.jwt);
  const requireAdmin = requireRole('admin');

  app.disable('x-powered-by');
  app.set('trust proxy', 1);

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
  app.use(express.json({ limit: '1mb' })); // documents can be uploaded as JSON

  app.get('/health', (_req, res) => res.json({ status: 'ok', service: 'ai' }));
  app.get('/health/ready', async (_req, res) => {
    try {
      await services.healthCheck();
      res.json({ status: 'ready' });
    } catch {
      res.status(503).json({ status: 'unavailable' });
    }
  });

  const ai = express.Router();
  ai.use(requireAuth);

  ai.get('/status', async (_req, res) => {
    res.json({
      provider: provider.name,
      chatModel: provider.chatModel,
      embeddingModel: provider.embeddingModel,
      knowledgeBase: await services.knowledgeService.stats(),
    });
  });

  ai.use('/', assistantRoutes(services));
  ai.use('/documents', knowledgeRoutes({ ...services, requireAdmin }));

  ai.post('/reindex', requireAdmin, async (_req, res) => {
    res.json({ reindexed: await services.knowledgeService.reindexMissing() });
  });

  app.use('/ai', ai);
  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
