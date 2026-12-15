import jwt from 'jsonwebtoken';
import { ForbiddenError, UnauthorizedError } from '../lib/errors.js';

/**
 * Verifies the `Authorization: Bearer <jwt>` header and attaches `req.user`.
 * @param {{ secret: string }} jwtConfig
 */
export function authenticate(jwtConfig) {
  return (req, _res, next) => {
    const header = req.get('authorization') ?? '';
    const [scheme, token] = header.split(' ');
    if (scheme !== 'Bearer' || !token) {
      return next(new UnauthorizedError());
    }
    try {
      const payload = jwt.verify(token, jwtConfig.secret, { algorithms: ['HS256'] });
      req.user = { id: payload.sub, email: payload.email, name: payload.name, role: payload.role };
      return next();
    } catch {
      return next(new UnauthorizedError('Invalid or expired token'));
    }
  };
}

/** Allow the request only for users with one of the given roles. */
export function requireRole(...roles) {
  return (req, _res, next) =>
    roles.includes(req.user?.role) ? next() : next(new ForbiddenError());
}
