import { ValidationError } from '../lib/errors.js';

/**
 * Validate and coerce request parts with zod schemas.
 * Parsed values are exposed on `req.validated` (Express 5 makes req.query read-only).
 *
 * @param {{ body?: import('zod').ZodTypeAny, query?: import('zod').ZodTypeAny,
 *           params?: import('zod').ZodTypeAny, headers?: import('zod').ZodTypeAny }} schemas
 */
export function validate(schemas) {
  return (req, _res, next) => {
    req.validated = {};
    for (const [part, schema] of Object.entries(schemas)) {
      const result = schema.safeParse(req[part] ?? {});
      if (!result.success) {
        const details = result.error.issues.map((issue) => ({
          field: [part, ...issue.path].join('.'),
          message: issue.message,
        }));
        return next(new ValidationError('Request validation failed', details));
      }
      req.validated[part] = result.data;
    }
    return next();
  };
}
