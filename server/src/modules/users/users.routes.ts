import { Router } from 'express';
import { z } from 'zod';
import { asyncHandler } from '../../lib/asyncHandler';
import { ok } from '../../lib/response';
import { Errors } from '../../lib/errors';
import { requireAuth } from '../../middleware/auth';
import { parseIdParam, validateBody } from '../../middleware/validate';
import { imageUpload, persistUploadedImage } from '../uploads/upload.middleware';
import {
  deleteAccount,
  getMe,
  getPublicProfile,
  listGenres,
  listSystems,
  replacePreferences,
  updateAccount,
  updateAvatar,
  updateProfile,
} from './users.service';

export const usersRouter = Router();

const updateAccountSchema = z.object({
  email: z.string().trim().email().max(255).optional(),
  timeZone: z.string().trim().min(1).max(64).optional(),
  notifyEmail: z.boolean().optional(),
  notifyInApp: z.boolean().optional(),
});

const updateProfileSchema = z.object({
  displayName: z.string().trim().min(1).max(80).optional(),
  bio: z.string().max(2000).nullable().optional(),
  experience: z.enum(['newcomer', 'casual', 'experienced', 'veteran']).optional(),
  playstyle: z.string().max(120).nullable().optional(),
  gmExperienceNotes: z.string().max(2000).nullable().optional(),
  visibility: z.enum(['public', 'members', 'private']).optional(),
});

const replacePreferencesSchema = z.object({
  systemIds: z.array(z.number().int().positive()).max(20).default([]),
  genreIds: z.array(z.number().int().positive()).max(20).default([]),
  availability: z
    .array(
      z.object({
        weekday: z.number().int().min(0).max(6),
        startTime: z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/),
        endTime: z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/),
      })
    )
    .max(30)
    .default([]),
});

usersRouter.get(
  '/systems',
  asyncHandler(async (_req, res) => {
    ok(res, await listSystems());
  })
);

usersRouter.get(
  '/genres',
  asyncHandler(async (_req, res) => {
    ok(res, await listGenres());
  })
);

usersRouter.get(
  '/me',
  requireAuth,
  asyncHandler(async (req, res) => {
    ok(res, await getMe(req.user!.id));
  })
);

usersRouter.patch(
  '/me',
  requireAuth,
  validateBody(updateAccountSchema),
  asyncHandler(async (req, res) => {
    ok(res, await updateAccount(req.user!.id, req.body));
  })
);

usersRouter.patch(
  '/me/profile',
  requireAuth,
  validateBody(updateProfileSchema),
  asyncHandler(async (req, res) => {
    ok(res, await updateProfile(req.user!.id, req.body));
  })
);

usersRouter.put(
  '/me/preferences',
  requireAuth,
  validateBody(replacePreferencesSchema),
  asyncHandler(async (req, res) => {
    ok(res, await replacePreferences(req.user!.id, req.body));
  })
);

usersRouter.post(
  '/me/avatar',
  requireAuth,
  imageUpload.single('file'),
  asyncHandler(async (req, res) => {
    if (!req.file) {
      throw Errors.validation('Image file is required.', { file: 'Select an image file.' });
    }
    const url = await persistUploadedImage(req.file, `avatars/${req.user!.id}`);
    ok(res, await updateAvatar(req.user!.id, url));
  })
);

usersRouter.delete(
  '/me',
  requireAuth,
  asyncHandler(async (req, res) => {
    await deleteAccount(req.user!.id);
    ok(res, { deleted: true });
  })
);

usersRouter.get(
  '/users/:id/profile',
  requireAuth,
  asyncHandler(async (req, res) => {
    const id = parseIdParam(req.params.id);
    ok(res, await getPublicProfile(id, req.user!.id));
  })
);
