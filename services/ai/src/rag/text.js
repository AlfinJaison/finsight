/**
 * Text utilities shared by the local embedding model and the extractive answerer.
 */

const STOPWORDS = new Set(
  `a an the and or but if then else of to in on at by for with from as is are was were be been
   being it its this that these those there here what which who whom whose when where why how
   do does did doing have has had having i me my mine we our you your he she they them their
   can could should would will shall may might must not no yes so than too very just also about
   into over under again any all each few more most other some such only own same up down out
   off per via am please tell know want need get got`.split(/\s+/),
);

/** Very small stemmer: enough to match "transfers" with "transfer" or "fees" with "fee". */
function stem(token) {
  if (token.length > 4 && token.endsWith('ies')) return `${token.slice(0, -3)}y`;
  if (token.length > 4 && token.endsWith('ing')) return token.slice(0, -3);
  if (token.length > 3 && token.endsWith('ed')) return token.slice(0, -2);
  if (token.length > 3 && token.endsWith('s') && !token.endsWith('ss')) return token.slice(0, -1);
  return token;
}

/**
 * Lower-case, split on non-alphanumerics, drop stopwords, stem.
 * @param {string} text
 * @returns {string[]}
 */
export function tokenize(text) {
  return (text.toLowerCase().normalize('NFKD').match(/[a-z0-9]+/g) ?? [])
    .filter((t) => !STOPWORDS.has(t) && t.length > 1)
    .map(stem);
}

/**
 * Split prose into sentences, keeping punctuation.
 * @param {string} text
 * @returns {string[]}
 */
export function splitSentences(text) {
  return (text.replace(/\s+/g, ' ').match(/[^.!?]+(?:[.!?]+(?=\s|$)|$)/g) ?? [])
    .map((s) => s.trim())
    .filter(Boolean);
}
