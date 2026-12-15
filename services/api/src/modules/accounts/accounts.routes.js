import { Router } from 'express';
import { z } from 'zod';
import { validate } from '../../middleware/validate.js';

const accountParams = z.object({ accountId: z.string().uuid() });

const transactionsQuery = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  category: z.string().trim().max(40).optional(),
  direction: z.enum(['debit', 'credit']).optional(),
  search: z.string().trim().max(100).optional(),
});

/** Routes are mounted behind `authenticate`, so `req.user` is always set. */
export function accountsRoutes({ accountsService }) {
  const router = Router();

  router.get('/', async (req, res) => {
    res.json({ items: await accountsService.listAccounts(req.user.id) });
  });

  router.get('/:accountId', validate({ params: accountParams }), async (req, res) => {
    res.json(await accountsService.getAccount(req.user.id, req.validated.params.accountId));
  });

  router.get(
    '/:accountId/transactions',
    validate({ params: accountParams, query: transactionsQuery }),
    async (req, res) => {
      const { accountId } = req.validated.params;
      res.json(await accountsService.listTransactions(req.user.id, accountId, req.validated.query));
    },
  );

  router.get('/:accountId/categories', validate({ params: accountParams }), async (req, res) => {
    const items = await accountsService.listCategories(req.user.id, req.validated.params.accountId);
    res.json({ items });
  });

  return router;
}
