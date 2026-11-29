import { Request, Response, NextFunction } from 'express';
import { ZodError } from 'zod';
import { AppError } from '../lib/errors';
import { env } from '../config/env';

export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction
): void {
  if (err instanceof AppError) {
    res.status(err.status).json({
      error: {
        code: err.code,
        message: err.message,
        ...(err.fields ? { fields: err.fields } : {}),
      },
    });
    return;
  }

  if (err instanceof ZodError) {
    const fields: Record<string, string> = {};
    for (const issue of err.issues) {
      const key = issue.path.join('.') || '_root';
      fields[key] = issue.message;
    }
    res.status(400).json({
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Validation failed.',
        fields,
      },
    });
    return;
  }

  const dbErr = err as { code?: string; sqlMessage?: string; message?: string };
  if (dbErr?.code === 'ER_DUP_ENTRY') {
    const msg = dbErr.sqlMessage || '';
    if (msg.includes('uq_users_email')) {
      res.status(409).json({
        error: {
          code: 'EMAIL_TAKEN',
          message: 'That email address is already registered.',
          fields: { email: 'Email is already in use.' },
        },
      });
      return;
    }
    if (msg.includes('uq_users_username')) {
      res.status(409).json({
        error: {
          code: 'USERNAME_TAKEN',
          message: 'That username is already taken.',
          fields: { username: 'Username is already in use.' },
        },
      });
      return;
    }
    if (msg.includes('uq_one_open_application')) {
      res.status(409).json({
        error: {
          code: 'DUPLICATE_APPLICATION',
          message: 'You already have an open application for this campaign.',
        },
      });
      return;
    }
    res.status(409).json({
      error: {
        code: 'CONFLICT',
        message: 'Duplicate resource conflict.',
      },
    });
    return;
  }

  if (env.nodeEnv !== 'test') {
    console.error('[errorHandler]', err);
  }

  res.status(500).json({
    error: {
      code: 'INTERNAL_ERROR',
      message: 'An unexpected error occurred.',
    },
  });
}
