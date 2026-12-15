import { batches, postJson } from './http.js';

/**
 * OpenAI (or any OpenAI-compatible endpoint: Azure OpenAI via a gateway,
 * LM Studio, vLLM, LiteLLM...) for chat completions and embeddings.
 *
 * @param {{ apiKey: string, baseUrl: string, chatModel: string, embeddingModel: string }} options
 * @returns {import('./index.js').AiProvider}
 */
export function createOpenAiProvider({ apiKey, baseUrl, chatModel, embeddingModel }) {
  const headers = { authorization: `Bearer ${apiKey}` };
  const url = (path) => `${baseUrl.replace(/\/$/, '')}${path}`;

  return {
    name: 'openai',
    chatModel,
    embeddingModel,

    async embed(texts) {
      const vectors = [];
      for (const batch of batches(texts, 64)) {
        const result = await postJson(
          url('/embeddings'),
          { model: embeddingModel, input: batch },
          { headers, provider: 'openai' },
        );
        // The API may return items out of order; `index` is authoritative.
        result.data.sort((a, b) => a.index - b.index).forEach((d) => vectors.push(d.embedding));
      }
      return vectors;
    },

    async generate({ messages }) {
      const result = await postJson(
        url('/chat/completions'),
        { model: chatModel, messages, temperature: 0.2, max_tokens: 600 },
        { headers, provider: 'openai' },
      );
      return result.choices?.[0]?.message?.content?.trim() ?? '';
    },
  };
}
