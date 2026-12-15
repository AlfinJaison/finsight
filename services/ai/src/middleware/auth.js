import jwt from 'jsonwebtoken';
import { ForbiddenError, UnauthorizedError } from '../lib/errors.js';

/**
 * Verifies JWTs issued by the API service (shared HS256 secret).
 * The raw token is kept on `req.accessToken` so it can be forwarded to the
 * banking API: the AI service never gets more access than the user has.
 * @param {{ secret: string }} jwtConfig
 */
export function authenticate(jwtConfig) {
  return (req, _res, next) => {
    const [scheme, token] = (req.get('authorization') ?? '').split(' ');
    if (scheme !== 'Bearer' || !token) return next(new UnauthorizedError());
    try {
      const payload = jwt.verify(token, jwtConfig.secret, { algorithms: ['HS256'] });
      req.user = { id: payload.sub, email: payload.email, name: payload.name, role: payload.role };
      req.accessToken = token;
      return next();
    } catch {
      return next(new UnauthorizedError('Invalid or expired token'));
    }
  };
}

export function requireRole(...roles) {
  return (req, _res, next) =>
    roles.includes(req.user?.role) ? next() : next(new ForbiddenError());
}
