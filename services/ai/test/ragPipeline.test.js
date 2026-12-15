import { before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { createLocalProvider } from '../src/providers/local.js';
import { createKnowledgeService } from '../src/modules/knowledge/knowledge.service.js';
import { createAssistantService } from '../src/modules/assistant/assistant.service.js';
import { indexKnowledgeBase, titleFromMarkdown } from '../src/bootstrap/indexKnowledgeBase.js';

/**
 * End-to-end RAG test: the real knowledge-base markdown files are chunked,
 * embedded with the local provider and searched through an in-memory vector
 * store that mirrors the pgvector repository contract.
 */
const KB_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../knowledge-base');
const silentLogger = { info() {}, warn() {}, error() {} };
const cosine = (a, b) => a.reduce((sum, v, i) => sum + v * b[i], 0);

function createInMemoryStores() {
  const documents = [];
  const chunks = [];
  const audit = [];

  const knowledgeRepo = {
    async findDocumentByHash(_ex, hash) {
      return documents.find((d) => d.contentHash === hash) ?? null;
    },
    async insertDocument(_ex, doc) {
      const row = { id: `doc-${documents.length + 1}`, ...doc };
      documents.push(row);
      return row;
    },
    async insertChunks(_ex, documentId, model, newChunks) {
      for (const c of newChunks) chunks.push({ ...c, documentId, model });
    },
    async findDocumentsMissingEmbeddings(_ex, model) {
      return documents.filter((d) => !chunks.some((c) => c.documentId === d.id && c.model === model));
    },
    async searchChunks(_ex, { embedding, embeddingModel, limit }) {
      return chunks
        .filter((c) => c.model === embeddingModel)
        .map((c) => ({
          documentId: c.documentId,
          title: documents.find((d) => d.id === c.documentId).title,
          heading: c.heading,
          content: c.content,
          score: cosine(embedding, c.embedding),
        }))
        .sort((a, b) => b.score - a.score)
        .slice(0, limit);
    },
  };

  const assistantRepo = {
    async insertAuditEntry(_ex, entry) {
      audit.push(entry);
      return `audit-${audit.length}`;
    },
  };

  const db = { transaction: (work) => work({}) };
  return { db, knowledgeRepo, assistantRepo, documents, chunks, audit };
}

describe('RAG pipeline (local provider, real knowledge base)', () => {
  const stores = createInMemoryStores();
  const provider = createLocalProvider();
  const knowledgeService = createKnowledgeService({
    db: stores.db,
    repo: stores.knowledgeRepo,
    provider,
    rag: { topK: 4, minScore: 0.1 },
    logger: silentLogger,
  });
  const summaryCalls = [];
  const assistant = createAssistantService({
    db: stores.db,
    repo: stores.assistantRepo,
    provider,
    knowledgeService,
    bankingApi: {
      async getSummary(token, days) {
        summaryCalls.push({ token, days });
        return {
          periodDays: days,
          totalBalance: '21507.47',
          accounts: [{ type: 'current', accountNumber: '****3456', balance: '21507.47' }],
          totals: { spent: '2000.00', income: '28500.00', net: '26500.00' },
          byCategory: [{ category: 'dining', total: '350.25', count: 7, share: 17.5 }],
          topMerchants: [],
          recentTransactions: [],
        };
      },
    },
    logger: silentLogger,
  });

  const ask = (question) =>
    assistant.chat({ user: { id: 'u1' }, accessToken: 'token-123', question });

  before(async () => {
    await indexKnowledgeBase({ dir: KB_DIR, knowledgeService, logger: silentLogger });
  });

  it('indexes every policy document (but not the README) exactly once', async () => {
    assert.equal(stores.documents.length, 5);
    assert.ok(stores.chunks.length > 20);
    await indexKnowledgeBase({ dir: KB_DIR, knowledgeService, logger: silentLogger });
    assert.equal(stores.documents.length, 5, 're-running is idempotent');
  });

  const policyCases = [
    ['How much does an international ATM withdrawal cost?', 'ATM withdrawal fees', /AED 15/],
    ['What is the daily transfer limit?', 'Daily transfer limit', /AED 50,000/],
    ['My card was stolen, what should I do?', 'Lost or stolen card', /freeze/i],
    ['What profit rate does the savings account pay?', 'Profit rate', /4\.2%/],
    ['How long do I have to dispute a transaction?', 'Disputing a card transaction', /60 days/],
  ];

  for (const [question, expectedSection, expectedFact] of policyCases) {
    it(`answers "${question}" from the right section`, async () => {
      const result = await ask(question);
      assert.ok(result.sources[0].heading.endsWith(expectedSection), result.sources[0].heading);
      assert.match(result.answer, expectedFact);
      assert.match(result.answer, /\[1\]/, 'answer cites its source');
      assert.equal(result.usedAccountData, false);
    });
  }

  it('declines questions outside the knowledge base', async () => {
    const result = await ask('What is the capital of France?');
    assert.equal(result.sources.length, 0);
    assert.match(result.answer, /couldn't find/);
  });

  it("uses the user's own token to fetch account data for personal questions", async () => {
    const result = await ask('How much did I spend on dining in the last 14 days?');
    assert.equal(result.usedAccountData, true);
    assert.deepEqual(summaryCalls.at(-1), { token: 'token-123', days: 14 });
    assert.match(result.answer, /AED 350\.25 on dining/);
  });

  it('redacts PII before search, generation and audit', async () => {
    const result = await ask('Why was card 4111 1111 1111 1111 charged a foreign transaction fee?');
    assert.deepEqual(result.redactions, { CARD: 1 });
    const entry = stores.audit.at(-1);
    assert.doesNotMatch(entry.question, /4111/);
    assert.match(entry.question, /\[CARD\]/);
    assert.equal(entry.provider, 'local');
  });
});

describe('titleFromMarkdown', () => {
  it('prefers the first H1 and falls back to the file name', () => {
    assert.equal(titleFromMarkdown('# Fees and Charges\n\ntext', 'x.md'), 'Fees and Charges');
    assert.equal(titleFromMarkdown('no heading', 'card-disputes_faq.md'), 'Card Disputes Faq');
  });
});
