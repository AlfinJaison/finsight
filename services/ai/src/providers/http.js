import { UpstreamError } from '../lib/errors.js';

/**
 * POST JSON with a timeout and readable errors. Provider error bodies are not
 * forwarded to clients (they can contain account or key details).
 *
 * @param {string} url
 * @param {object} body
 * @param {{ headers?: Record<string, string>, timeoutMs?: number, provider: string }} options
 */
export async function postJson(url, body, { headers = {}, timeoutMs = 60_000, provider }) {
  let response;
  try {
    response = await fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...headers },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (err) {
    const reason = err.name === 'TimeoutError' ? 'timed out' : 'is unreachable';
    throw new UpstreamError(`AI provider "${provider}" ${reason}`, 'AI_PROVIDER_UNAVAILABLE');
  }

  if (!response.ok) {
    const detail = await response.text().catch(() => '');
    const error = new UpstreamError(
      `AI provider "${provider}" returned HTTP ${response.status}`,
      'AI_PROVIDER_ERROR',
    );
    error.upstreamBody = detail.slice(0, 500); // for server logs only
    throw error;
  }
  return response.json();
}

/** Split an array into batches to respect provider input limits. */
export function batches(items, size) {
  const out = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}
