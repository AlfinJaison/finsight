import { UpstreamError } from '../lib/errors.js';

/**
 * Client for the core banking API. Calls are made with the *user's own*
 * token, so the AI service can only see what that user is allowed to see.
 *
 * @param {{ baseUrl: string, timeoutMs?: number }} options
 */
export function createBankingApiClient({ baseUrl, timeoutMs = 5_000 }) {
  return {
    /**
     * @param {string} accessToken
     * @param {number} days
     */
    async getSummary(accessToken, days) {
      let response;
      try {
        response = await fetch(`${baseUrl}/api/insights/summary?days=${days}`, {
          headers: { authorization: `Bearer ${accessToken}` },
          signal: AbortSignal.timeout(timeoutMs),
        });
      } catch {
        throw new UpstreamError('Banking API is unreachable', 'BANKING_API_UNAVAILABLE');
      }
      if (!response.ok) {
        throw new UpstreamError(`Banking API returned HTTP ${response.status}`, 'BANKING_API_ERROR');
      }
      return response.json();
    },
  };
}
