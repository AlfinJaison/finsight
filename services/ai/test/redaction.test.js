import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { redactPII } from '../src/rag/redaction.js';

describe('redactPII', () => {
  it('masks IBANs with and without spaces', () => {
    assert.equal(redactPII('to AE070331234567890123456 now').text, 'to [IBAN] now');
    assert.equal(redactPII('to AE07 0331 2345 6789 0123 456').text, 'to [IBAN]');
  });

  it('masks card numbers, emails, UAE mobiles and Emirates IDs', () => {
    const { text, redactions } = redactPII(
      'Card 4111 1111 1111 1111, mail jane.doe@example.ae, call +971 50 123 4567 or 0501234567, EID 784-1990-1234567-1',
    );
    assert.equal(text, 'Card [CARD], mail [EMAIL], call [PHONE] or [PHONE], EID [EMIRATES_ID]');
    assert.deepEqual(redactions, { CARD: 1, EMAIL: 1, PHONE: 2, EMIRATES_ID: 1 });
  });

  it('leaves normal banking questions untouched', () => {
    const question = 'How much did I spend on dining in the last 30 days? Is AED 2.50 the fee?';
    assert.deepEqual(redactPII(question), { text: question, redactions: {} });
  });

  it('does not treat ordinary words after a code-like token as an IBAN', () => {
    assert.equal(redactPII('ab12 this is my text').text, 'ab12 this is my text');
  });
});
