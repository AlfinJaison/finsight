import { createLocalProvider } from './local.js';
import { createOpenAiProvider } from './openai.js';
import { createOllamaProvider } from './ollama.js';

/**
 * Common contract for every AI backend. The rest of the service only depends
 * on this interface, so providers can be swapped with one environment variable.
 *
 * @typedef {object} AiProvider
 * @property {string} name
 * @property {string} chatModel
 * @property {string} embeddingModel  stored with every chunk; changing it triggers re-indexing
 * @property {(texts: string[]) => Promise<number[][]>} embed
 * @property {(input: { messages: object[], question: string, contexts: object[],
 *             accountSummary: object|null, intent: object }) => Promise<string>} generate
 */

/**
 * @param {import('../config.js').AiConfig} config
 * @returns {AiProvider}
 */
export function createProvider(config) {
  switch (config.provider) {
    case 'openai':
      return createOpenAiProvider(config.openai);
    case 'ollama':
      return createOllamaProvider(config.ollama);
    case 'local':
      return createLocalProvider();
    default:
      throw new Error(`Unknown AI provider: ${config.provider}`);
  }
}
