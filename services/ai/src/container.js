import { createKnowledgeService } from './modules/knowledge/knowledge.service.js';
import { knowledgeRepository } from './modules/knowledge/knowledge.repository.js';
import { createAssistantService } from './modules/assistant/assistant.service.js';
import { assistantRepository } from './modules/assistant/assistant.repository.js';
import { createBankingApiClient } from './clients/bankingApi.js';

/** Composition root for the AI service. */
export function createServices({ db, config, provider, logger }) {
  const knowledgeService = createKnowledgeService({
    db,
    repo: knowledgeRepository,
    provider,
    rag: config.rag,
    logger,
  });

  const assistantService = createAssistantService({
    db,
    repo: assistantRepository,
    provider,
    knowledgeService,
    bankingApi: createBankingApiClient({ baseUrl: config.bankingApiUrl }),
    logger,
  });

  return {
    knowledgeService,
    assistantService,
    healthCheck: async () => {
      await db.query('SELECT 1');
    },
  };
}
