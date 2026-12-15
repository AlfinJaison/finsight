/**
 * Typed application errors. The error-handling middleware maps these to HTTP
 * responses, so services never deal with status codes directly.
 */
export class AppError extends Error {
  /**
   * @param {string} message human-readable, safe to show to clients
   * @param {{ status?: number, code?: string, details?: unknown }} [options]
   */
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

export class ConflictError extends AppError {
  constructor(message, code = 'CONFLICT') {
    super(message, { status: 409, code });
  }
}

/** A request that is well-formed but violates a banking rule (limits, funds...). */
export class BusinessRuleError extends AppError {
  constructor(code, message, details) {
    super(message, { status: 422, code, details });
  }
}
