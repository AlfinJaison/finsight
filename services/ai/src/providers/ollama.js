import { batches, postJson } from './http.js';

/**
 * Ollama: fully local, open-weight models (e.g. llama3.2 + nomic-embed-text).
 * Good fit for banks that cannot send data to third-party APIs.
 *
 * @param {{ baseUrl: string, chatModel: string, embeddingModel: string }} options
 * @returns {import('./index.js').AiProvider}
 */
export function createOllamaProvider({ baseUrl, chatModel, embeddingModel }) {
  const url = (path) => `${baseUrl.replace(/\/$/, '')}${path}`;

  return {
    name: 'ollama',
    chatModel,
    embeddingModel,

    async embed(texts) {
      const vectors = [];
      for (const batch of batches(texts, 32)) {
        const result = await postJson(
          url('/api/embed'),
          { model: embeddingModel, input: batch },
          { provider: 'ollama', timeoutMs: 120_000 },
        );
        vectors.push(...result.embeddings);
      }
      return vectors;
    },

    async generate({ messages }) {
      const result = await postJson(
        url('/api/chat'),
        { model: chatModel, messages, stream: false, options: { temperature: 0.2 } },
        { provider: 'ollama', timeoutMs: 180_000 },
      );
      return result.message?.content?.trim() ?? '';
    },
  };
}
