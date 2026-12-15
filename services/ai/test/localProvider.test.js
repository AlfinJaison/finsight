import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  LOCAL_EMBEDDING_DIM,
  createLocalProvider,
  extractiveAnswer,
  hashingEmbedding,
} from '../src/providers/local.js';

const cosine = (a, b) => a.reduce((sum, v, i) => sum + v * b[i], 0);

describe('hashingEmbedding', () => {
  it('returns deterministic unit vectors of the configured size', () => {
    const a = hashingEmbedding('daily transfer limit');
    const b = hashingEmbedding('daily transfer limit');
    assert.equal(a.length, LOCAL_EMBEDDING_DIM);
    assert.deepEqual(a, b);
    assert.ok(Math.abs(Math.hypot(...a) - 1) < 1e-9);
  });

  it('scores related text higher than unrelated text', () => {
    const query = hashingEmbedding('What is the daily transfer limit?');
    const related = hashingEmbedding('The daily limit for outgoing transfers is AED 50,000.');
    const unrelated = hashingEmbedding('Freeze a stolen card in the mobile app.');
    assert.ok(cosine(query, related) > cosine(query, unrelated) + 0.2);
  });

  it('never returns a zero vector (pgvector cannot compare those)', () => {
    const v = hashingEmbedding('the and of');
    assert.ok(Math.hypot(...v) > 0);
  });
});

describe('extractiveAnswer', () => {
  const contexts = [
    {
      content:
        'Withdrawals from FinSight ATMs are free. International ATM withdrawals are charged AED 15 per withdrawal.',
    },
    { content: 'Replacement cards cost AED 30.' },
  ];

  it('quotes the most relevant sentence with its citation', () => {
    const answer = extractiveAnswer({
      question: 'How much is an international ATM withdrawal?',
      contexts,
      accountSummary: null,
      intent: { topics: [], category: null },
    });
    assert.match(answer, /International ATM withdrawals are charged AED 15 per withdrawal\. \[1\]/);
    assert.doesNotMatch(answer, /Replacement/);
  });

  it('summarises account data for personal questions', () => {
    const summary = {
      periodDays: 30,
      totalBalance: '1500.00',
      accounts: [{ type: 'current', accountNumber: '****3456', balance: '1500.00' }],
      totals: { spent: '420.50', income: '1000.00', net: '579.50' },
      byCategory: [{ category: 'dining', total: '120.00', count: 4, share: 28.5 }],
      topMerchants: [],
      recentTransactions: [],
    };
    const answer = extractiveAnswer({
      question: 'How much did I spend on restaurants?',
      contexts: [],
      accountSummary: summary,
      intent: { topics: ['spending', 'balance'], category: 'dining' },
    });
    assert.match(answer, /total balance is AED 1,500\.00 \(current \*\*\*\*3456/);
    assert.match(answer, /spent AED 120\.00 on dining across 4 transactions \(28\.5%/);
  });

  it('admits when nothing relevant was found instead of guessing', () => {
    const answer = extractiveAnswer({
      question: 'What is the capital of France?',
      contexts: [],
      accountSummary: null,
      intent: { topics: [], category: null },
    });
    assert.match(answer, /couldn't find/);
  });
});

describe('createLocalProvider', () => {
  it('implements the provider contract', async () => {
    const provider = createLocalProvider();
    assert.equal(provider.name, 'local');
    assert.equal(provider.embeddingModel, `hashing-${LOCAL_EMBEDDING_DIM}`);
    const vectors = await provider.embed(['a fee', 'a card']);
    assert.equal(vectors.length, 2);
  });
});
