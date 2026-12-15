import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { validate } from '../../middleware/validate.js';

const loginSchema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(1, 'Password is required'),
});

const registerSchema = z.object({
  email: z.string().trim().toLowerCase().email(),
  fullName: z.string().trim().min(2).max(100),
  password: z
    .string()
    .min(10, 'Password must be at least 10 characters')
    .regex(/[A-Z]/, 'Password must contain an uppercase letter')
    .regex(/[a-z]/, 'Password must contain a lowercase letter')
    .regex(/\d/, 'Password must contain a number'),
});

/**
 * @param {{ authService: ReturnType<typeof import('./auth.service.js').createAuthService>,
 *           authenticate: import('express').RequestHandler }} deps
 */
export function authRoutes({ authService, authenticate }) {
  const router = Router();

  // Brute-force protection on credential endpoints.
  const credentialLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 20,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: { error: { code: 'RATE_LIMITED', message: 'Too many attempts, try again later' } },
  });

  router.post('/login', credentialLimiter, validate({ body: loginSchema }), async (req, res) => {
    res.json(await authService.login(req.validated.body));
  });

  router.post(
    '/register',
    credentialLimiter,
    validate({ body: registerSchema }),
    async (req, res) => {
      res.status(201).json(await authService.register(req.validated.body));
    },
  );

  router.get('/me', authenticate, async (req, res) => {
    res.json({ user: await authService.getProfile(req.user.id) });
  });

  return router;
}
