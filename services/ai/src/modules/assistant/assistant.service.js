import { redactPII } from '../../rag/redaction.js';
import { detectIntent } from '../../rag/intent.js';
import { buildMessages } from '../../rag/prompt.js';

const SNIPPET_LENGTH = 220;

/**
 * Orchestrates one assistant turn:
 *
 *   question ─► redact PII ─► detect intent ─┬─► vector search (knowledge base)
 *                                            └─► account summary (banking API, user's token)
 *            ─► build grounded prompt ─► LLM ─► audit log ─► answer + citations
 *
 * @param {{ db: object,
 *           repo: typeof import('./assistant.repository.js').assistantRepository,
 *           provider: import('../../providers/index.js').AiProvider,
 *           knowledgeService: ReturnType<typeof import('../knowledge/knowledge.service.js').createKnowledgeService>,
 *           bankingApi: ReturnType<typeof import('../../clients/bankingApi.js').createBankingApiClient>,
 *           logger: import('pino').Logger,
 *           now?: () => number }} deps
 */
export function createAssistantService({ db, repo, provider, knowledgeService, bankingApi, logger, now = Date.now }) {
  /** Account data is helpful, not essential: degrade gracefully if the API is down. */
  async function loadAccountSummary(accessToken, intent) {
    if (!intent.usesAccountData) return null;
    try {
      return await bankingApi.getSummary(accessToken, intent.days);
    } catch (err) {
      logger.warn({ err: err.message }, 'Could not load account summary; answering without it');
      return null;
    }
  }

  return {
    /**
     * @param {{ user: { id: string }, accessToken: string, question: string,
     *           history?: Array<{ role: 'user'|'assistant', content: string }> }} input
     */
    async chat({ user, accessToken, question, history = [] }) {
      const startedAt = now();

      const { text: safeQuestion, redactions } = redactPII(question);
      const safeHistory = history.map((turn) => ({
        role: turn.role,
        content: redactPII(turn.content).text,
      }));
      const intent = detectIntent(safeQuestion);

      const [contexts, accountSummary] = await Promise.all([
        knowledgeService.search(safeQuestion),
        loadAccountSummary(accessToken, intent),
      ]);

      const messages = buildMessages({
        question: safeQuestion,
        contexts,
        accountSummary,
        history: safeHistory,
      });

      const answer = await provider.generate({
        messages,
        question: safeQuestion,
        contexts,
        accountSummary,
        intent,
      });

      const sources = contexts.map((c, i) => ({
        ref: i + 1,
        documentId: c.documentId,
        title: c.title,
        heading: c.heading,
        score: Math.round(c.score * 1000) / 1000,
        snippet: c.content.length > SNIPPET_LENGTH ? `${c.content.slice(0, SNIPPET_LENGTH)}…` : c.content,
      }));

      const latencyMs = now() - startedAt;
      const usedAccountData = accountSummary !== null;

      // Fail closed: an answer that cannot be audited is not returned.
      const auditId = await repo.insertAuditEntry(db, {
        userId: user.id,
        question: safeQuestion,
        answer,
        provider: provider.name,
        model: provider.chatModel,
        usedAccountData,
        sources: sources.map(({ ref, documentId, title, heading, score }) => ({
          ref,
          documentId,
          title,
          heading,
          score,
        })),
        latencyMs,
      });

      return {
        id: auditId,
        answer,
        sources,
        usedAccountData,
        redactions,
        intent: { topics: intent.topics, days: intent.days, category: intent.category },
        provider: provider.name,
        model: provider.chatModel,
        latencyMs,
      };
    },

    history(userId, limit = 20) {
      return repo.listForUser(db, userId, limit);
    },
  };
}
