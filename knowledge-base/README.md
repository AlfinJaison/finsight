# Knowledge base

Markdown files in this folder are indexed by the AI service on startup and used for
retrieval-augmented generation (RAG). Add a `.md` file and restart the `ai` container
(or upload through the **Knowledge base** page) to make it searchable.

- One `# Title` per file; `##` headings become the section shown in citations.
- Files are de-duplicated by content hash, so restarts never create duplicates.
- This `README.md` is not indexed.

> FinSight Bank is a fictional bank. All policies, fees and limits here are sample content
> created for demonstration purposes.
