import { Router, Response } from 'express';
import { asyncHandler } from '../../lib/asyncHandler';
import { created, ok } from '../../lib/response';
import { Errors } from '../../lib/errors';
import { requireAuth } from '../../middleware/auth';
import { authLimiter } from '../../middleware/rateLimit';
import { validateBody } from '../../middleware/validate';
import { env } from '../../config/env';
import {
  forgotPasswordSchema,
  loginSchema,
  refreshSchema,
  registerSchema,
  resetPasswordSchema,
} from './auth.schema';
import {
  loginUser,
  registerUser,
  requestPasswordReset,
  resetPassword,
  revokeRefreshToken,
  rotateRefreshToken,
} from './auth.service';

export const authRouter = Router();

function setRefreshCookie(res: Response, token: string): void {
  res.cookie('qb_refresh', token, {
    httpOnly: true,
    secure: env.nodeEnv === 'production',
    sameSite: env.nodeEnv === 'production' ? 'none' : 'lax',
    maxAge: env.jwt.refreshDays * 24 * 3600 * 1000,
    path: '/api/v1/auth',
  });
}

authRouter.post(
  '/auth/register',
  authLimiter,
  validateBody(registerSchema),
  asyncHandler(async (req, res) => {
    const result = await registerUser(req.body);
    setRefreshCookie(res, result.refreshToken);
    created(res, result);
  })
);

authRouter.post(
  '/auth/login',
  authLimiter,
  validateBody(loginSchema),
  asyncHandler(async (req, res) => {
    const result = await loginUser(req.body.identifier, req.body.password);
    setRefreshCookie(res, result.refreshToken);
    ok(res, result);
  })
);

authRouter.post(
  '/auth/refresh',
  validateBody(refreshSchema),
  asyncHandler(async (req, res) => {
    const rawToken = req.body.refreshToken || req.cookies?.qb_refresh;
    if (!rawToken) {
      throw Errors.unauthenticated('Refresh token is required.');
    }
    const result = await rotateRefreshToken(rawToken);
    setRefreshCookie(res, result.refreshToken);
    ok(res, result);
  })
);

authRouter.post(
  '/auth/logout',
  requireAuth,
  asyncHandler(async (req, res) => {
    const rawToken = req.body?.refreshToken || req.cookies?.qb_refresh;
    await revokeRefreshToken(rawToken, req.user!.id);
    res.clearCookie('qb_refresh', { path: '/api/v1/auth' });
    ok(res, { loggedOut: true });
  })
);

authRouter.post(
  '/auth/forgot-password',
  authLimiter,
  validateBody(forgotPasswordSchema),
  asyncHandler(async (req, res) => {
    await requestPasswordReset(req.body.email);
    ok(res, {
      message: 'If an account matches that email, a password reset link has been sent.',
    });
  })
);

authRouter.post(
  '/auth/reset-password',
  authLimiter,
  validateBody(resetPasswordSchema),
  asyncHandler(async (req, res) => {
    await resetPassword(req.body.token, req.body.password);
    ok(res, { reset: true });
  })
);
