/**
 * Lightweight, rule-based intent detection. Decides whether a question is
 * about the user's *own* money (so the assistant should fetch account data)
 * and which period it refers to.
 *
 * Rules beat an extra LLM call here: they are free, deterministic and easy to
 * audit, which matters in a regulated environment.
 */

const PERSONAL = /\b(my|i|i'?ve|i'?m|me|mine)\b/i;

const TOPICS = {
  balance: /\b(balances?|how much (?:money )?(?:do )?i have|funds)\b/i,
  spending: /\b(spen[dt]|spending|expenses?|budget|paid for|outgoings?)\b/i,
  merchants: /\b(merchants?|shops?|stores?|where did i)\b/i,
  income: /\b(income|salary|earn(?:ed|ings)?|cash ?flow|net|saved|saving)\b/i,
  recent: /\b(recent|latest|last few) (?:transactions?|payments?|activity)\b/i,
};

/** Keyword -> ledger category, so "taxi" finds "transport". */
const CATEGORY_KEYWORDS = {
  groceries: ['grocery', 'groceries', 'supermarket', 'carrefour', 'spinneys', 'lulu', 'waitrose'],
  dining: ['dining', 'restaurant', 'restaurants', 'food delivery', 'eating out', 'coffee', 'talabat', 'deliveroo'],
  transport: ['transport', 'taxi', 'taxis', 'uber', 'careem', 'fuel', 'petrol', 'metro', 'nol'],
  utilities: ['utilities', 'utility', 'electricity', 'water bill', 'dewa', 'internet', 'phone bill'],
  shopping: ['shopping', 'clothes', 'amazon', 'noon', 'ikea'],
  entertainment: ['entertainment', 'cinema', 'movies', 'netflix', 'spotify', 'streaming'],
  health: ['health', 'pharmacy', 'gym', 'fitness', 'doctor', 'medical'],
  rent: ['rent', 'housing', 'landlord'],
};

/**
 * @param {string} question
 * @returns {{ usesAccountData: boolean, topics: string[], days: number, category: string|null }}
 */
export function detectIntent(question) {
  const topics = Object.entries(TOPICS)
    .filter(([, pattern]) => pattern.test(question))
    .map(([topic]) => topic);

  const category = detectCategory(question);
  if (category && !topics.includes('spending')) topics.push('spending');

  return {
    usesAccountData: PERSONAL.test(question) && topics.length > 0,
    topics,
    days: detectPeriodDays(question),
    category,
  };
}

function detectCategory(question) {
  const q = question.toLowerCase();
  for (const [category, keywords] of Object.entries(CATEGORY_KEYWORDS)) {
    if (keywords.some((k) => new RegExp(`\\b${k}\\b`).test(q))) return category;
  }
  return null;
}

/** "last 7 days" -> 7, "past 2 months" -> 60, "this week" -> 7. Defaults to 30. */
export function detectPeriodDays(question) {
  const q = question.toLowerCase();
  const clamp = (n) => Math.min(365, Math.max(1, n));

  let m = /\b(?:last|past|previous)\s+(\d{1,3})\s+days?\b/.exec(q);
  if (m) return clamp(Number(m[1]));
  m = /\b(?:last|past|previous)\s+(\d{1,2})\s+weeks?\b/.exec(q);
  if (m) return clamp(Number(m[1]) * 7);
  m = /\b(?:last|past|previous)\s+(\d{1,2})\s+months?\b/.exec(q);
  if (m) return clamp(Number(m[1]) * 30);
  if (/\b(?:this|last|past)\s+week\b|\bweekly\b/.test(q)) return 7;
  if (/\b(?:this|last|past)\s+quarter\b|\bthree months\b/.test(q)) return 90;
  if (/\b(?:this|last|past)\s+year\b/.test(q)) return 365;
  return 30;
}
