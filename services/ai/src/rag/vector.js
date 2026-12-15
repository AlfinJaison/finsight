/**
 * Serialize a JS number array to pgvector's text format: "[0.1,0.2,...]".
 * Used with a `$1::vector` cast, so no pgvector client library is needed.
 * @param {number[]} values
 */
export function toPgVector(values) {
  if (!Array.isArray(values) || values.length === 0 || values.some((v) => !Number.isFinite(v))) {
    throw new TypeError('Embedding must be a non-empty array of finite numbers');
  }
  return `[${values.join(',')}]`;
}
