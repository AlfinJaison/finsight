/**
 * PII redaction applied to user input BEFORE it is embedded, sent to an LLM
 * provider or written to the audit log. Order matters: more specific patterns
 * (Emirates ID, IBAN) run before the generic card-number pattern.
 */
const RULES = [
  { type: 'EMIRATES_ID', pattern: /\b784[- ]?\d{4}[- ]?\d{7}[- ]?\d\b/g },
  // Country code + check digits + 4-char groups (optionally space separated).
  { type: 'IBAN', pattern: /\b[A-Z]{2}\d{2}(?:\s?[A-Z0-9]{4}){2,7}(?:\s?[A-Z0-9]{1,3})?\b/gi },
  { type: 'CARD', pattern: /\b(?:\d[ -]?){12,18}\d\b/g },
  { type: 'EMAIL', pattern: /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g },
  { type: 'PHONE', pattern: /(?:\+971|00971|\b0)[ -]?5\d(?:[ -]?\d){7}\b/g },
];

/**
 * @param {string} text
 * @returns {{ text: string, redactions: Record<string, number> }}
 */
export function redactPII(text) {
  const redactions = {};
  let result = text;
  for (const { type, pattern } of RULES) {
    result = result.replace(pattern, () => {
      redactions[type] = (redactions[type] ?? 0) + 1;
      return `[${type}]`;
    });
  }
  return { text: result, redactions };
}
