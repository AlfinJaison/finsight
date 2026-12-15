import { Router } from 'express';
import { z } from 'zod';
import { validate } from '../../middleware/validate.js';
import { toMinorUnits } from '../../lib/money.js';

const transferBody = z.object({
  fromAccountId: z.string().uuid(),
  toAccountNumber: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^AE\d{21}$/, 'Must be a 23-character UAE account number (AE + 21 digits)'),
  amount: z
    .union([z.string(), z.number()])
    .transform((value, ctx) => {
      try {
        const minor = toMinorUnits(value);
        if (minor > 0) return minor;
      } catch {
        /* fall through to the issue below */
      }
      ctx.addIssue({ code: 'custom', message: 'Amount must be a positive number with up to 2 decimals' });
      return z.NEVER;
    }),
  description: z.string().trim().max(140).optional(),
});

const transferHeaders = z.object({
  'idempotency-key': z
    .string({ required_error: 'Idempotency-Key header is required' })
    .min(8)
    .max(128),
});

const listQuery = z.object({ limit: z.coerce.number().int().min(1).max(100).default(20) });

export function transfersRoutes({ transfersService }) {
  const router = Router();

  router.post('/', validate({ headers: transferHeaders, body: transferBody }), async (req, res) => {
    const { amount, ...rest } = req.validated.body;
    const result = await transfersService.createTransfer(req.user.id, {
      ...rest,
      amountMinor: amount,
      idempotencyKey: req.validated.headers['idempotency-key'],
    });
    res.status(result.replayed ? 200 : 201).set('Idempotent-Replayed', String(result.replayed));
    res.json(result.transfer);
  });

  router.get('/', validate({ query: listQuery }), async (req, res) => {
    res.json({ items: await transfersService.listTransfers(req.user.id, req.validated.query.limit) });
  });

  return router;
}
