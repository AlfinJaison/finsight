import pino from 'pino';

/**
 * Structured JSON logger. Secrets and credentials are redacted so they never
 * reach log aggregation (a common audit finding in banking environments).
 * @param {{ level: string }} options
 */
export function createLogger({ level }) {
  return pino({
    level,
    base: { service: 'api' },
    redact: {
      paths: ['req.headers.authorization', 'req.headers.cookie', '*.password', '*.passwordHash'],
      censor: '[REDACTED]',
    },
  });
}
