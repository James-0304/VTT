import { z } from 'zod';

export const registerSchema = z.object({
  email: z.string().trim().email('Enter a valid email address.').max(255),
  username: z
    .string()
    .trim()
    .min(3, 'Username must be at least 3 characters.')
    .max(40, 'Username cannot exceed 40 characters.')
    .regex(/^[a-zA-Z0-9_.-]+$/, 'Username may contain letters, numbers, _, ., and -.'),
  password: z
    .string()
    .min(10, 'Password needs at least 10 characters.')
    .max(128, 'Password is too long.'),
  displayName: z.string().trim().min(1).max(80).optional(),
  timeZone: z.string().trim().min(1).max(64).optional(),
});

export const loginSchema = z.object({
  identifier: z.string().trim().min(1, 'Enter your email or username.'),
  password: z.string().min(1, 'Enter your password.'),
});

export const refreshSchema = z.object({
  refreshToken: z.string().min(1).optional(),
});

export const forgotPasswordSchema = z.object({
  email: z.string().trim().email('Enter a valid email address.'),
});

export const resetPasswordSchema = z.object({
  token: z.string().min(1, 'Reset token is required.'),
  password: z
    .string()
    .min(10, 'Password needs at least 10 characters.')
    .max(128, 'Password is too long.'),
});
