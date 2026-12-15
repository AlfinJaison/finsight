import { toPgVector } from '../../rag/vector.js';

/** Data access for the knowledge base (documents, chunks, vector search). */
export const knowledgeRepository = {
  async findDocumentByHash(executor, contentHash) {
    const { rows } = await executor.query(
      'SELECT id, title, source, created_at FROM kb_documents WHERE content_hash = $1',
      [contentHash],
    );
    return rows[0] ?? null;
  },

  async insertDocument(executor, { title, source, content, contentHash }) {
    const { rows } = await executor.query(
      `INSERT INTO kb_documents (title, source, content, content_hash)
       VALUES ($1, $2, $3, $4) RETURNING id, title, source, created_at`,
      [title, source, content, contentHash],
    );
    return rows[0];
  },

  async insertChunks(executor, documentId, embeddingModel, chunks) {
    for (const chunk of chunks) {
      await executor.query(
        `INSERT INTO kb_chunks (document_id, chunk_index, heading, content, embedding, embedding_model)
         VALUES ($1, $2, $3, $4, $5::vector, $6)
         ON CONFLICT (document_id, embedding_model, chunk_index) DO NOTHING`,
        [documentId, chunk.index, chunk.heading, chunk.content, toPgVector(chunk.embedding), embeddingModel],
      );
    }
  },

  /** Documents that have no chunks yet for the given embedding model. */
  async findDocumentsMissingEmbeddings(executor, embeddingModel) {
    const { rows } = await executor.query(
      `SELECT d.id, d.title, d.content FROM kb_documents d
       WHERE NOT EXISTS (
         SELECT 1 FROM kb_chunks c WHERE c.document_id = d.id AND c.embedding_model = $1)`,
      [embeddingModel],
    );
    return rows;
  },

  async listDocuments(executor, embeddingModel) {
    const { rows } = await executor.query(
      `SELECT d.id, d.title, d.source, d.created_at, length(d.content) AS characters,
              COUNT(c.id)::int AS chunks
       FROM kb_documents d
       LEFT JOIN kb_chunks c ON c.document_id = d.id AND c.embedding_model = $1
       GROUP BY d.id ORDER BY d.title`,
      [embeddingModel],
    );
    return rows.map((r) => ({
      id: r.id,
      title: r.title,
      source: r.source,
      characters: r.characters,
      chunks: r.chunks,
      createdAt: r.created_at,
    }));
  },

  async deleteDocument(executor, id) {
    const { rowCount } = await executor.query('DELETE FROM kb_documents WHERE id = $1', [id]);
    return rowCount > 0;
  },

  /**
   * Nearest chunks by cosine distance (pgvector `<=>`), restricted to vectors
   * produced by the current embedding model.
   */
  async searchChunks(executor, { embedding, embeddingModel, limit }) {
    const { rows } = await executor.query(
      `SELECT c.id, c.document_id, c.heading, c.content, d.title,
              1 - (c.embedding <=> $1::vector) AS score
       FROM kb_chunks c JOIN kb_documents d ON d.id = c.document_id
       WHERE c.embedding_model = $2
       ORDER BY c.embedding <=> $1::vector
       LIMIT $3`,
      [toPgVector(embedding), embeddingModel, limit],
    );
    return rows.map((r) => ({
      chunkId: r.id,
      documentId: r.document_id,
      title: r.title,
      heading: r.heading,
      content: r.content,
      score: Number(r.score),
    }));
  },

  async stats(executor, embeddingModel) {
    const { rows } = await executor.query(
      `SELECT (SELECT COUNT(*)::int FROM kb_documents) AS documents,
              (SELECT COUNT(*)::int FROM kb_chunks WHERE embedding_model = $1) AS chunks`,
      [embeddingModel],
    );
    return rows[0];
  },
};
