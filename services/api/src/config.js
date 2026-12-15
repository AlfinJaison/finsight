import { z } from 'zod';

/**
 * Environment schema. The service refuses to start with invalid configuration
 * rather than failing later at request time.
 */
const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(4000),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
  DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),
  JWT_SECRET: z.string().min(32, 'JWT_SECRET must be at least 32 characters'),
  JWT_EXPIRES_IN: z.string().default('1h'),
  CORS_ORIGIN: z.string().default('*'),
  DAILY_TRANSFER_LIMIT: z.coerce.number().positive().default(50000),
});

/**
 * @param {NodeJS.ProcessEnv} env
 * @returns {Readonly<AppConfig>}
 *
 * @typedef {object} AppConfig
 * @property {'development'|'test'|'production'} env
 * @property {number} port
 * @property {string} logLevel
 * @property {string} databaseUrl
 * @property {{ secret: string, expiresIn: string }} jwt
 * @property {true|string[]} corsOrigin
 * @property {number} dailyTransferLimitMinor
 */
export function loadConfig(env = process.env) {
  const parsed = envSchema.safeParse(env);
  if (!parsed.success) {
    const issues = parsed.error.issues.map((i) => `  - ${i.path.join('.')}: ${i.message}`);
    throw new Error(`Invalid configuration:\n${issues.join('\n')}`);
  }
  const c = parsed.data;

  return Object.freeze({
    env: c.NODE_ENV,
    port: c.PORT,
    logLevel: c.LOG_LEVEL,
    databaseUrl: c.DATABASE_URL,
    jwt: { secret: c.JWT_SECRET, expiresIn: c.JWT_EXPIRES_IN },
    corsOrigin: c.CORS_ORIGIN === '*' ? true : c.CORS_ORIGIN.split(',').map((o) => o.trim()),
    dailyTransferLimitMinor: Math.round(c.DAILY_TRANSFER_LIMIT * 100),
  });
}
