import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';

/** Title = first "# Heading" of the file, falling back to the file name. */
export function titleFromMarkdown(markdown, fileName) {
  const heading = /^#\s+(.+)$/m.exec(markdown);
  if (heading) return heading[1].trim();
  return path
    .basename(fileName, path.extname(fileName))
    .replace(/[-_]+/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

/**
 * Ingest every markdown file in `dir` (except README.md), then embed any
 * document that is missing vectors for the active model. Safe to run on every
 * start: ingestion is idempotent by content hash.
 */
export async function indexKnowledgeBase({ dir, knowledgeService, logger }) {
  let files = [];
  try {
    files = (await readdir(dir)).filter((f) => f.endsWith('.md') && f.toLowerCase() !== 'readme.md');
  } catch (err) {
    logger.warn({ dir, err: err.message }, 'Knowledge base directory not readable; skipping seed');
  }

  let created = 0;
  for (const file of files.sort()) {
    const content = await readFile(path.join(dir, file), 'utf8');
    const result = await knowledgeService.ingestDocument({
      title: titleFromMarkdown(content, file),
      source: file,
      content,
    });
    if (result.created) created += 1;
  }

  const reindexed = await knowledgeService.reindexMissing();
  logger.info({ files: files.length, created, reindexed }, 'Knowledge base ready');
}

/**
 * Run indexing in the background with retries, so the HTTP server can start
 * even if the model backend (e.g. Ollama pulling a model) is not ready yet.
 */
export function startBackgroundIndexing(options, { retries = 20, delayMs = 15_000 } = {}) {
  const { logger } = options;
  let attempt = 0;

  const run = async () => {
    attempt += 1;
    try {
      await indexKnowledgeBase(options);
    } catch (err) {
      if (attempt >= retries) {
        logger.error({ err }, 'Knowledge base indexing failed permanently');
        return;
      }
      logger.warn({ attempt, err: err.message }, `Indexing failed, retrying in ${delayMs / 1000}s`);
      setTimeout(run, delayMs).unref();
    }
  };

  run();
}
