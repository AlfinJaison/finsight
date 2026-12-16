import { Router } from 'express';
import { z } from 'zod';
import { validate } from '../../middleware/validate.js';

const createDocumentBody = z.object({
  title: z.string().trim().min(3).max(200),
  content: z.string().trim().min(20, 'Document is too short').max(200_000, 'Document is too large'),
  source: z.string().trim().max(200).default('upload'),
});

const idParams = z.object({ id: z.string().uuid() });

/**
 * Knowledge-base management is admin-only. Customers never need the document list:
 * the assistant searches the knowledge base internally and cites its sources in answers.
 */
export function knowledgeRoutes({ knowledgeService, requireAdmin }) {
  const router = Router();

  router.get('/', requireAdmin, async (_req, res) => {
    res.json({ items: await knowledgeService.listDocuments() });
  });

  router.post('/', requireAdmin, validate({ body: createDocumentBody }), async (req, res) => {
    const { document, created } = await knowledgeService.ingestDocument(req.validated.body);
    res.status(created ? 201 : 200).json({ document, created });
  });

  router.delete('/:id', requireAdmin, validate({ params: idParams }), async (req, res) => {
    await knowledgeService.deleteDocument(req.validated.params.id);
    res.status(204).end();
  });

  return router;
}
