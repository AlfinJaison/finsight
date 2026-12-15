import { bigrams, splitSentences, tokenize } from '../rag/text.js';

/**
 * Offline provider: works with zero configuration, no API key and no model download.
 *
 * Embeddings: the "hashing trick". Unigrams and bigrams are hashed into a
 * fixed-size, signed vector and L2-normalized, so cosine similarity in pgvector
 * behaves like TF-weighted keyword overlap. Much weaker than neural embeddings,
 * but deterministic and good enough for a demo knowledge base.
 *
 * Generation: extractive. It quotes the most relevant sentences from the
 * retrieved chunks (with citations) and summarises account data with templates.
 * It never fabricates text, which is the right failure mode for banking.
 */

export const LOCAL_EMBEDDING_DIM = 512;

/** 32-bit FNV-1a hash. */
function fnv1a(str) {
  let hash = 0x811c9dc5;
  for (let i = 0; i < str.length; i += 1) {
    hash ^= str.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

/**
 * @param {string} text
 * @param {number} [dim]
 * @returns {number[]} unit-length vector
 */
export function hashingEmbedding(text, dim = LOCAL_EMBEDDING_DIM) {
  const vector = new Array(dim).fill(0);
  const tokens = tokenize(text);
  const features = [
    ...tokens.map((t) => [t, 1]),
    ...bigrams(tokens).map((b) => [b, 0.5]),
  ];

  for (const [feature, weight] of features) {
    const h = fnv1a(feature);
    const sign = h & 0x80000000 ? -1 : 1;
    vector[h % dim] += sign * weight;
  }

  // Sub-linear term frequency dampens repeated words.
  for (let i = 0; i < dim; i += 1) {
    vector[i] = Math.sign(vector[i]) * Math.log1p(Math.abs(vector[i]));
  }

  const norm = Math.hypot(...vector);
  if (norm === 0) {
    vector[0] = 1; // pgvector cannot compute cosine distance for a zero vector
    return vector;
  }
  return vector.map((v) => v / norm);
}

// ---------------------------------------------------------------------------
// Extractive answering
// ---------------------------------------------------------------------------

const formatAed = (value) =>
  `AED ${Number(value).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/** Pick the sentences that best overlap the question, keeping citation numbers. */
export function extractRelevantSentences(question, contexts, maxSentences = 3) {
  const qTokens = tokenize(question);
  const questionTokens = new Set(qTokens);
  const questionBigrams = new Set(bigrams(qTokens));
  if (questionTokens.size === 0) return [];

  const scored = [];
  contexts.forEach((ctx, ctxIndex) => {
    splitSentences(ctx.content).forEach((sentence, position) => {
      const sentenceTokens = tokenize(sentence);
      const tokens = new Set(sentenceTokens);
      let overlap = 0;
      for (const t of tokens) if (questionTokens.has(t)) overlap += 1;
      if (overlap === 0) return;
      // Matching phrases ("international atm") is a much stronger signal than single words.
      for (const b of new Set(bigrams(sentenceTokens))) if (questionBigrams.has(b)) overlap += 1;
      // Favour higher-ranked chunks and earlier sentences slightly.
      const score = overlap / Math.sqrt(tokens.size + 1) - ctxIndex * 0.05 - position * 0.01;
      scored.push({ sentence, ref: ctxIndex + 1, score, ctxIndex, position });
    });
  });

  return scored
    .sort((a, b) => b.score - a.score)
    .slice(0, maxSentences)
    .sort((a, b) => a.ctxIndex - b.ctxIndex || a.position - b.position);
}

function describeAccountData(summary, intent) {
  const lines = [];
  const period = `the last ${summary.periodDays} days`;
  const topics = new Set(intent.topics);

  if (topics.has('balance')) {
    const accounts = summary.accounts
      .map((a) => `${a.type} ${a.accountNumber}: ${formatAed(a.balance)}`)
      .join('; ');
    lines.push(`Your total balance is ${formatAed(summary.totalBalance)} (${accounts}).`);
  }

  if (topics.has('spending')) {
    if (intent.category) {
      const match = summary.byCategory.find((c) => c.category === intent.category);
      lines.push(
        match
          ? `In ${period} you spent ${formatAed(match.total)} on ${intent.category} across ${match.count} transactions (${match.share}% of your spending).`
          : `I found no ${intent.category} spending in ${period}.`,
      );
    } else {
      const top = summary.byCategory
        .slice(0, 3)
        .map((c) => `${c.category} ${formatAed(c.total)} (${c.share}%)`)
        .join(', ');
      lines.push(`In ${period} you spent ${formatAed(summary.totals.spent)} in total.`);
      if (top) lines.push(`Your biggest categories were ${top}.`);
    }
  }

  if (topics.has('merchants') && summary.topMerchants.length) {
    const merchants = summary.topMerchants
      .slice(0, 3)
      .map((m) => `${m.merchant} ${formatAed(m.total)} (${m.count}x)`)
      .join(', ');
    lines.push(`Your top merchants in ${period} were ${merchants}.`);
  }

  if (topics.has('income')) {
    lines.push(
      `In ${period} your income was ${formatAed(summary.totals.income)} against spending of ${formatAed(summary.totals.spent)}, a net of ${formatAed(summary.totals.net)}.`,
    );
  }

  if (topics.has('recent') && summary.recentTransactions.length) {
    const recent = summary.recentTransactions
      .slice(0, 3)
      .map((t) => `${t.description} (${t.direction === 'debit' ? '-' : '+'}${formatAed(t.amount)})`)
      .join('; ');
    lines.push(`Your latest transactions: ${recent}.`);
  }

  return lines;
}

/**
 * @param {{ question: string, contexts: object[], accountSummary: object|null,
 *           intent: { topics: string[], category: string|null } }} input
 * @returns {string}
 */
export function extractiveAnswer({ question, contexts, accountSummary, intent }) {
  const parts = [];

  if (accountSummary) parts.push(...describeAccountData(accountSummary, intent));

  // When the question is about the user's own data, policy text is supporting detail only.
  const maxSentences = accountSummary ? 1 : 3;
  const sentences = extractRelevantSentences(question, contexts, maxSentences);
  if (sentences.length) {
    parts.push(sentences.map((s) => `${s.sentence} [${s.ref}]`).join(' '));
  }

  if (!parts.length) {
    return "I couldn't find information about that in FinSight Bank's policies. Please contact support at 800-FINSIGHT for help.";
  }
  return parts.join('\n\n');
}

/** @returns {import('./index.js').AiProvider} */
export function createLocalProvider() {
  return {
    name: 'local',
    chatModel: 'extractive-v1',
    embeddingModel: `hashing-${LOCAL_EMBEDDING_DIM}`,
    async embed(texts) {
      return texts.map((t) => hashingEmbedding(t));
    },
    async generate(input) {
      return extractiveAnswer(input);
    },
  };
}
