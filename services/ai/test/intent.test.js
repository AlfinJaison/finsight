import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { detectIntent, detectPeriodDays } from '../src/rag/intent.js';

describe('detectIntent', () => {
  it('uses account data for personal spending questions and finds the category', () => {
    const intent = detectIntent('How much did I spend on taxis last week?');
    assert.equal(intent.usesAccountData, true);
    assert.ok(intent.topics.includes('spending'));
    assert.equal(intent.category, 'transport');
    assert.equal(intent.days, 7);
  });

  it('detects balance and income questions', () => {
    assert.deepEqual(detectIntent("What's my balance?").topics, ['balance']);
    assert.ok(detectIntent('What was my net cash flow in the past 3 months?').topics.includes('income'));
  });

  it('does not fetch account data for general policy questions', () => {
    for (const q of [
      'What is the minimum balance for a savings account?',
      'How much does an international transfer cost?',
      'Can I dispute a card transaction?',
    ]) {
      assert.equal(detectIntent(q).usesAccountData, false, q);
    }
  });
});

describe('detectPeriodDays', () => {
  const cases = [
    ['in the last 14 days', 14],
    ['past 2 weeks', 14],
    ['previous 3 months', 90],
    ['this week', 7],
    ['last quarter', 90],
    ['this year', 365],
    ['last 900 days', 365],
    ['anything else', 30],
  ];
  for (const [text, days] of cases) {
    it(`"${text}" -> ${days}`, () => assert.equal(detectPeriodDays(text), days));
  }
});
