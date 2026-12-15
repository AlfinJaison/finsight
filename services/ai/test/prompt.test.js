import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { SYSTEM_PROMPT, buildMessages } from '../src/rag/prompt.js';

describe('buildMessages', () => {
  const contexts = [
    { title: 'Fees', heading: 'Fees > ATM', content: 'International ATM withdrawals cost AED 15.' },
    { title: 'Cards', heading: null, content: 'Freeze your card in the app.' },
  ];

  it('puts the system prompt first and numbers the policy excerpts', () => {
    const messages = buildMessages({ question: 'ATM fee?', contexts, accountSummary: null });
    assert.equal(messages[0].role, 'system');
    assert.equal(messages[0].content, SYSTEM_PROMPT);

    const user = messages.at(-1).content;
    assert.match(user, /<policy_context>\n\[1\] Fees - Fees > ATM\nInternational ATM/);
    assert.match(user, /\[2\] Cards\nFreeze/);
    assert.match(user, /<account_data>\n\(not requested\)/);
    assert.match(user, /Question: ATM fee\?$/);
  });

  it('includes compacted account data and keeps only recent history', () => {
    const history = Array.from({ length: 10 }, (_, i) => ({
      role: i % 2 ? 'assistant' : 'user',
      content: `turn ${i}`,
    }));
    const summary = {
      periodDays: 30,
      currency: 'AED',
      totalBalance: '100.00',
      accounts: [],
      totals: { spent: '10.00', income: '0.00', net: '-10.00' },
      byCategory: [{ category: 'dining', total: '10.00', count: 1, share: 100 }],
      topMerchants: [],
      recentTransactions: [],
      internalOnlyField: 'should not be sent',
    };
    const messages = buildMessages({ question: 'q', contexts: [], accountSummary: summary, history });

    assert.equal(messages.length, 1 + 6 + 1, 'system + 6 history turns + question');
    assert.equal(messages[1].content, 'turn 4');
    const user = messages.at(-1).content;
    assert.match(user, /"sharePercent": 100/);
    assert.doesNotMatch(user, /internalOnlyField/);
    assert.match(user, /no relevant policy excerpts found/);
  });
});
