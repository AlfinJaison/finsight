import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { validate } from '../../middleware/validate.js';

const chatBody = z.object({
  question: z.string().trim().min(2, 'Ask a question').max(1000),
  history: z
    .array(
      z.object({
        role: z.enum(['user', 'assistant']),
        content: z.string().max(4000),
      }),
    )
    .max(12)
    .default([]),
});

const historyQuery = z.object({ limit: z.coerce.number().int().min(1).max(100).default(20) });

export function assistantRoutes({ assistantService }) {
  const router = Router();

  // LLM calls are expensive: limit per user, not per IP.
  const chatLimiter = rateLimit({
    windowMs: 60_000,
    limit: 20,
    keyGenerator: (req) => req.user.id,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: { error: { code: 'RATE_LIMITED', message: 'Too many questions, wait a minute' } },
  });

  router.post('/chat', chatLimiter, validate({ body: chatBody }), async (req, res) => {
    const result = await assistantService.chat({
      user: req.user,
      accessToken: req.accessToken,
      ...req.validated.body,
    });
    res.json(result);
  });

  router.get('/history', validate({ query: historyQuery }), async (req, res) => {
    res.json({ items: await assistantService.history(req.user.id, req.validated.query.limit) });
  });

  return router;
}
