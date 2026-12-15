import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { chunkMarkdown } from '../src/rag/chunker.js';
import { splitSentences, tokenize } from '../src/rag/text.js';

describe('chunkMarkdown', () => {
  const doc = `# Fees

Intro paragraph.

## ATM fees

Local ATMs are free.

International ATMs cost AED 15.

### Abroad

Extra 2.5% applies.`;

  it('creates one chunk per small section with the heading path', () => {
    const chunks = chunkMarkdown(doc);
    assert.deepEqual(
      chunks.map((c) => c.heading),
      ['Fees', 'Fees > ATM fees', 'Fees > ATM fees > Abroad'],
    );
    assert.equal(chunks[1].content, 'Local ATMs are free.\n\nInternational ATMs cost AED 15.');
    assert.deepEqual(chunks.map((c) => c.index), [0, 1, 2]);
  });

  it('never exceeds maxChars and keeps every sentence', () => {
    const sentences = Array.from({ length: 40 }, (_, i) => `Sentence number ${i} talks about fees.`);
    const chunks = chunkMarkdown(`# Big\n\n${sentences.join(' ')}`, { maxChars: 200, overlapChars: 40 });

    assert.ok(chunks.length > 1);
    assert.ok(chunks.every((c) => c.content.length <= 200), 'chunk too long');
    const joined = chunks.map((c) => c.content).join(' ');
    for (const s of sentences) assert.ok(joined.includes(s), `missing: ${s}`);
  });

  it('overlaps consecutive chunks within a section', () => {
    const paragraphs = Array.from({ length: 6 }, (_, i) => `Paragraph ${i} ${'word '.repeat(20)}end${i}.`);
    const chunks = chunkMarkdown(`# T\n\n${paragraphs.join('\n\n')}`, { maxChars: 260, overlapChars: 60 });
    assert.ok(chunks.length >= 2);
    assert.ok(chunks[1].content.includes(`end${chunks[0].content.match(/end(\d)\.$/)[1]}.`));
  });

  it('hard-wraps a single sentence longer than maxChars', () => {
    const chunks = chunkMarkdown(`# T\n\n${'x'.repeat(500)}`, { maxChars: 200, overlapChars: 0 });
    assert.ok(chunks.every((c) => c.content.length <= 200));
    assert.equal(chunks.map((c) => c.content).join(''), 'x'.repeat(500));
  });

  it('handles documents without headings and strips blockquote markers', () => {
    const [chunk] = chunkMarkdown('> Quoted note.\n\nPlain text.');
    assert.equal(chunk.heading, null);
    assert.equal(chunk.content, 'Quoted note.\n\nPlain text.');
  });
});

describe('text utilities', () => {
  it('does not split sentences on decimals or amounts', () => {
    assert.deepEqual(splitSentences('The rate is 4.2% per year. Fees are AED 2.50 each.'), [
      'The rate is 4.2% per year.',
      'Fees are AED 2.50 each.',
    ]);
  });

  it('tokenizes with stopword removal and light stemming', () => {
    assert.deepEqual(tokenize('What are the transfer fees for cards?'), ['transfer', 'fee', 'card']);
  });
});
