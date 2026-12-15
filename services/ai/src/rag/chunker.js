import { splitSentences } from './text.js';

/**
 * @typedef {object} Chunk
 * @property {number} index    position within the document
 * @property {string|null} heading  heading path, e.g. "Fees and Charges > ATM withdrawal fees"
 * @property {string} content
 */

/**
 * Split a markdown document into retrieval-sized chunks.
 *
 * Strategy (structure-aware, which retrieves far better than fixed windows):
 *  1. Split into sections at headings, remembering the heading path.
 *  2. Pack whole paragraphs into chunks up to `maxChars`.
 *  3. Paragraphs that are too long are split by sentence; sentences that are
 *     still too long are hard-wrapped.
 *  4. Consecutive chunks in the same section share `overlapChars` of context.
 *
 * @param {string} markdown
 * @param {{ maxChars?: number, overlapChars?: number }} [options]
 * @returns {Chunk[]}
 */
export function chunkMarkdown(markdown, { maxChars = 900, overlapChars = 150 } = {}) {
  const chunks = [];
  for (const section of splitSections(markdown)) {
    const pieces = section.paragraphs.flatMap((p) => splitLongText(p, maxChars));
    let current = '';

    for (const piece of pieces) {
      const candidate = current ? `${current}\n\n${piece}` : piece;
      if (candidate.length <= maxChars || !current) {
        current = candidate;
        continue;
      }
      chunks.push({ heading: section.heading, content: current });
      const overlap = tail(current, overlapChars);
      current = overlap && overlap.length + piece.length + 2 <= maxChars ? `${overlap}\n\n${piece}` : piece;
    }
    if (current) chunks.push({ heading: section.heading, content: current });
  }
  return chunks.map((c, index) => ({ index, ...c }));
}

/** Group lines into sections at markdown headings, tracking the heading hierarchy. */
function splitSections(markdown) {
  const sections = [];
  const headingStack = [];
  let lines = [];

  const flush = () => {
    const paragraphs = lines
      .join('\n')
      .split(/\n\s*\n/)
      .map((p) => p.replace(/^>\s?/gm, '').replace(/\s*\n\s*/g, ' ').trim())
      .filter(Boolean);
    if (paragraphs.length) {
      sections.push({ heading: headingStack.filter(Boolean).join(' > ') || null, paragraphs });
    }
    lines = [];
  };

  for (const line of markdown.replace(/\r\n/g, '\n').split('\n')) {
    const match = /^(#{1,6})\s+(.*)$/.exec(line);
    if (match) {
      flush();
      const level = match[1].length;
      headingStack.length = level - 1;
      headingStack[level - 1] = match[2].trim();
    } else {
      lines.push(line);
    }
  }
  flush();
  return sections;
}

function splitLongText(text, maxChars) {
  if (text.length <= maxChars) return [text];
  const parts = [];
  let current = '';
  for (const sentence of splitSentences(text)) {
    if (sentence.length > maxChars) {
      if (current) parts.push(current);
      current = '';
      for (let i = 0; i < sentence.length; i += maxChars) parts.push(sentence.slice(i, i + maxChars));
      continue;
    }
    const candidate = current ? `${current} ${sentence}` : sentence;
    if (candidate.length > maxChars) {
      parts.push(current);
      current = sentence;
    } else {
      current = candidate;
    }
  }
  if (current) parts.push(current);
  return parts;
}

/** Last `n` characters of `text`, starting on a word boundary. */
function tail(text, n) {
  if (n <= 0) return '';
  if (text.length <= n) return text;
  const slice = text.slice(-n);
  const firstSpace = slice.indexOf(' ');
  return firstSpace === -1 ? slice : slice.slice(firstSpace + 1);
}
