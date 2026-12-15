import { AppError } from '../lib/errors.js';

/** 404 for any route that did not match. */
export function notFoundHandler(req, res) {
  res.status(404).json({
    error: { code: 'NOT_FOUND', message: `Route ${req.method} ${req.path} not found`, requestId: req.id },
  });
}

/**
 * Central error handler. Known AppErrors are returned as-is; anything else is
 * logged and hidden behind a generic 500 so internals never leak to clients.
 */
export function errorHandler(err, req, res, _next) {
  // Malformed JSON body from express.json()
  if (err?.type === 'entity.parse.failed') {
    return res.status(400).json({
      error: { code: 'INVALID_JSON', message: 'Request body is not valid JSON', requestId: req.id },
    });
  }

  if (err instanceof AppError) {
    if (err.status >= 500) req.log?.error({ err }, err.message);
    return res.status(err.status).json({
      error: { code: err.code, message: err.message, details: err.details, requestId: req.id },
    });
  }

  req.log?.error({ err }, 'Unhandled error');
  return res.status(500).json({
    error: { code: 'INTERNAL_ERROR', message: 'Something went wrong', requestId: req.id },
  });
}
