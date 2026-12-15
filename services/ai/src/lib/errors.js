/**
 * Typed application errors, mapped to HTTP responses by the error handler.
 * (Mirrors services/api/src/lib/errors.js: services are deployed independently,
 * so they do not share runtime code.)
 */
export class AppError extends Error {
  constructor(message, { status = 500, code = 'INTERNAL_ERROR', details } = {}) {
    super(message);
    this.name = this.constructor.name;
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export class ValidationError extends AppError {
  constructor(message = 'Request validation failed', details) {
    super(message, { status: 400, code: 'VALIDATION_ERROR', details });
  }
}

export class UnauthorizedError extends AppError {
  constructor(message = 'Authentication required') {
    super(message, { status: 401, code: 'UNAUTHORIZED' });
  }
}

export class ForbiddenError extends AppError {
  constructor(message = 'You do not have permission to perform this action') {
    super(message, { status: 403, code: 'FORBIDDEN' });
  }
}

export class NotFoundError extends AppError {
  constructor(message = 'Resource not found') {
    super(message, { status: 404, code: 'NOT_FOUND' });
  }
}

/** An upstream dependency (LLM provider, banking API) failed. */
export class UpstreamError extends AppError {
  constructor(message, code = 'UPSTREAM_ERROR') {
    super(message, { status: 502, code });
  }
}
