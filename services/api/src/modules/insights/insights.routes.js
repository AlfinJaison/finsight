import { Router } from 'express';
import { z } from 'zod';
import { validate } from '../../middleware/validate.js';

const summaryQuery = z.object({
  days: z.coerce.number().int().min(1).max(365).default(30),
});

export function insightsRoutes({ insightsService }) {
  const router = Router();

  router.get('/summary', validate({ query: summaryQuery }), async (req, res) => {
    res.json(await insightsService.getSummary(req.user.id, req.validated.query.days));
  });

  return router;
}
