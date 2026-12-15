import { createHash } from 'node:crypto';
import { chunkMarkdown } from '../../rag/chunker.js';
import { NotFoundError } from '../../lib/errors.js';

/** Text that gets embedded: title and section give the chunk its context. */
export function embeddingInput(title, chunk) {
  return [title, chunk.heading, chunk.content].filter(Boolean).join('\n');
}

const sha256 = (text) => createHash('sha256').update(text).digest('hex');

/**
 * Ingestion and retrieval for the RAG knowledge base.
 *
 * @param {{ db: object, repo: typeof import('./knowledge.repository.js').knowledgeRepository,
 *           provider: import('../../providers/index.js').AiProvider,
 *           rag: { topK: number, minScore: number }, logger: import('pino').Logger }} deps
 */
export function createKnowledgeService({ db, repo, provider, rag, logger }) {
  /** Chunk + embed outside any DB transaction (embedding can take seconds). */
  async function prepareChunks(title, content) {
    const chunks = chunkMarkdown(content);
    const embeddings = await provider.embed(chunks.map((c) => embeddingInput(title, c)));
    return chunks.map((c, i) => ({ ...c, embedding: embeddings[i] }));
  }

  return {
    /**
     * Add a document. Idempotent by content hash.
     * @returns {Promise<{ document: object, created: boolean }>}
     */
    async ingestDocument({ title, source, content }) {
      const contentHash = sha256(content);
      const existing = await repo.findDocumentByHash(db, contentHash);
      if (existing) return { document: existing, created: false };

      const chunks = await prepareChunks(title, content);
      const document = await db.transaction(async (client) => {
        const doc = await repo.insertDocument(client, { title, source, content, contentHash });
        await repo.insertChunks(client, doc.id, provider.embeddingModel, chunks);
        return doc;
      });

      logger.info({ documentId: document.id, title, chunks: chunks.length }, 'Document ingested');
      return { document: { ...document, chunks: chunks.length }, created: true };
    },

    /**
     * Embed any document that has no vectors for the active model, e.g. after
     * switching AI_PROVIDER from local to openai.
     * @returns {Promise<number>} number of documents re-indexed
     */
    async reindexMissing() {
      const documents = await repo.findDocumentsMissingEmbeddings(db, provider.embeddingModel);
      for (const doc of documents) {
        const chunks = await prepareChunks(doc.title, doc.content);
        await db.transaction((client) =>
          repo.insertChunks(client, doc.id, provider.embeddingModel, chunks),
        );
        logger.info({ documentId: doc.id, model: provider.embeddingModel }, 'Document re-indexed');
      }
      return documents.length;
    },

    listDocuments() {
      return repo.listDocuments(db, provider.embeddingModel);
    },

    async deleteDocument(id) {
      const deleted = await repo.deleteDocument(db, id);
      if (!deleted) throw new NotFoundError('Document not found');
    },

    /**
     * Retrieve the chunks most relevant to `query`, dropping weak matches so
     * the model is not distracted by unrelated policy text.
     */
    async search(query, { topK = rag.topK, minScore = rag.minScore } = {}) {
      const [embedding] = await provider.embed([query]);
      const results = await repo.searchChunks(db, {
        embedding,
        embeddingModel: provider.embeddingModel,
        limit: topK,
      });
      return results.filter((r) => r.score >= minScore);
    },

    async stats() {
      return repo.stats(db, provider.embeddingModel);
    },
  };
}
