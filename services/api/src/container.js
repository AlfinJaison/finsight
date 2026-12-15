import { createAuthService } from './modules/auth/auth.service.js';
import { authRepository } from './modules/auth/auth.repository.js';
import { createAccountsService } from './modules/accounts/accounts.service.js';
import { accountsRepository } from './modules/accounts/accounts.repository.js';
import { createTransfersService } from './modules/transfers/transfers.service.js';
import { transfersRepository } from './modules/transfers/transfers.repository.js';
import { createInsightsService } from './modules/insights/insights.service.js';
import { insightsRepository } from './modules/insights/insights.repository.js';

/**
 * Composition root: wires repositories and services together.
 * Keeping this in one place makes the dependency graph explicit.
 */
export function createServices({ db, config }) {
  return {
    authService: createAuthService({ db, repo: authRepository, config }),
    accountsService: createAccountsService({ db, repo: accountsRepository }),
    transfersService: createTransfersService({ db, repo: transfersRepository, config }),
    insightsService: createInsightsService({ db, repo: insightsRepository }),
    healthCheck: async () => {
      await db.query('SELECT 1');
    },
  };
}
