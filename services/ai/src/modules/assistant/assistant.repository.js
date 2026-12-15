/** Persistence for the assistant's audit trail. */
export const assistantRepository = {
  async insertAuditEntry(executor, entry) {
    const { rows } = await executor.query(
      `INSERT INTO ai_audit_log (user_id, question_redacted, answer, provider, model,
                                 used_account_data, sources, latency_ms)
       VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, $8) RETURNING id`,
      [
        entry.userId,
        entry.question,
        entry.answer,
        entry.provider,
        entry.model,
        entry.usedAccountData,
        JSON.stringify(entry.sources),
        entry.latencyMs,
      ],
    );
    return rows[0].id;
  },

  async listForUser(executor, userId, limit) {
    const { rows } = await executor.query(
      `SELECT id, question_redacted, answer, provider, model, used_account_data, sources,
              latency_ms, created_at
       FROM ai_audit_log WHERE user_id = $1 ORDER BY created_at DESC LIMIT $2`,
      [userId, limit],
    );
    return rows.map((r) => ({
      id: r.id,
      question: r.question_redacted,
      answer: r.answer,
      provider: r.provider,
      model: r.model,
      usedAccountData: r.used_account_data,
      sources: r.sources,
      latencyMs: r.latency_ms,
      createdAt: r.created_at,
    }));
  },
};
