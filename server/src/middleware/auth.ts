import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env';
import { Errors } from '../lib/errors';

export interface AuthUser {
  id: number;
  email: string;
  username: string;
  platformRole: 'user' | 'admin';
  timeZone: string;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

export interface AccessTokenPayload {
  sub: string;
  email: string;
  username: string;
  platformRole: 'user' | 'admin';
  timeZone: string;
}

export function verifyAccessToken(token: string): AuthUser {
  try {
    const decoded = jwt.verify(token, env.jwt.accessSecret) as AccessTokenPayload;
    return {
      id: Number(decoded.sub),
      email: decoded.email,
      username: decoded.username,
      platformRole: decoded.platformRole,
      timeZone: decoded.timeZone || 'UTC',
    };
  } catch (err) {
    if (err instanceof jwt.TokenExpiredError) {
      throw Errors.tokenExpired();
    }
    throw Errors.unauthenticated('Invalid access token.');
  }
}

export function requireAuth(req: Request, _res: Response, next: NextFunction): void {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    return next(Errors.unauthenticated());
  }
  const token = header.slice(7).trim();
  if (!token) {
    return next(Errors.unauthenticated());
  }
  try {
    req.user = verifyAccessToken(token);
    next();
  } catch (err) {
    next(err);
  }
}

export function requireAdmin(req: Request, _res: Response, next: NextFunction): void {
  if (!req.user) {
    return next(Errors.unauthenticated());
  }
  if (req.user.platformRole !== 'admin') {
    return next(Errors.forbidden('ADMIN_REQUIRED', 'Admin access is required.'));
  }
  next();
}
