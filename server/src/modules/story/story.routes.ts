import { Router } from 'express';
import { z } from 'zod';
import { asyncHandler } from '../../lib/asyncHandler';
import { created, ok } from '../../lib/response';
import { Errors } from '../../lib/errors';
import { requireAuth } from '../../middleware/auth';
import { parseIdParam, validateBody } from '../../middleware/validate';
import { imageUpload, persistUploadedImage } from '../uploads/upload.middleware';
import {
  createEvent,
  createGmNote,
  createNpc,
  createScene,
  deleteGmNote,
  deleteNpc,
  deleteScene,
  listEvents,
  listGmNotes,
  listNpcs,
  listScenes,
  publishScene,
  updateEvent,
  updateGmNote,
  updateNpc,
  updateScene,
  updateSceneImage,
} from './story.service';

export const storyRouter = Router();

const sceneSchema = z.object({
  chapterId: z.number().int().positive().nullable().optional(),
  title: z.string().trim().min(1).max(150),
  description: z.string().max(10000).nullable().optional(),
  locationText: z.string().max(255).nullable().optional(),
  environmentText: z.string().max(255).nullable().optional(),
  status: z.enum(['draft', 'published']).optional(),
});

const npcSchema = z.object({
  name: z.string().trim().min(1).max(100),
  summary: z.string().max(2000).nullable().optional(),
  background: z.string().max(5000).nullable().optional(),
  relationships: z.string().max(2000).nullable().optional(),
  isRevealed: z.boolean().optional(),
});

const eventSchema = z.object({
  sceneId: z.number().int().positive().nullable().optional(),
  questId: z.number().int().positive().nullable().optional(),
  sessionId: z.number().int().positive().nullable().optional(),
  title: z.string().trim().min(1).max(150),
  description: z.string().max(5000).nullable().optional(),
  isPublic: z.boolean().optional(),
  occurredAt: z.string().datetime().nullable().optional(),
});

const noteSchema = z.object({
  title: z.string().max(150).nullable().optional(),
  body: z.string().min(1).max(20000),
});

storyRouter.get(
  '/campaigns/:id/scenes',
  requireAuth,
  asyncHandler(async (req, res) => {
    const campaignId = parseIdParam(req.params.id);
    ok(res, await listScenes(campaignId, req.user!.id));
  })
);

storyRouter.post(
  '/campaigns/:id/scenes',
  requireAuth,
  validateBody(sceneSchema),
  asyncHandler(async (req, res) => {
    const campaignId = parseIdParam(req.params.id);
    created(res, await createScene(campaignId, req.user!.id, req.body));
  })
);

storyRouter.patch(
  '/scenes/:id',
  requireAuth,
  validateBody(sceneSchema.partial()),
  asyncHandler(async (req, res) => {
    const id = parseIdParam(req.params.id);
    ok(res, await updateScene(id, req.user!.id, req.body));
  })
);

storyRouter.delete(
  '/scenes/:id',
  requireAuth,
  asyncHandler(async (req, res) => {
    const id = parseIdParam(req.params.id);
    await deleteScene(id, req.user!.id);
    ok(res, { deleted: true });
  })
);

storyRouter.post(
  '/scenes/:id/image',
  requireAuth,
  imageUpload.single('file'),
  asyncHandler(async (req, res) => {
    if (!req.file) throw Errors.validation('Image file is required.');
    const id = parseIdParam(req.params.id);
    const imageUrl = await persistUploadedImage(req.file, `scenes/${id}`);
    ok(res, await updateSceneImage(id, req.user!.id, imageUrl));
  })
);

storyRouter.post(
  '/scenes/:id/publish',
  requireAuth,
  asyncHandler(async (req, res) => {
    const id = parseIdParam(req.params.id);
    ok(res, await publishScene(id, req.user!.id));
  })
);

storyRouter.get(
  '/campaigns/:id/npcs',
  requireAuth,
  asyncHandler(async (req, res) => {
    const campaignId = parseIdParam(req.params.id);
    ok(res, await listNpcs(campaignId, req.user!.id));
  })
);

storyRouter.post(
  '/campaigns/:id/npcs',
  requireAuth,
  validateBody(npcSchema),
  asyncHandler(async (req, res) => {
    const campaignId = parseIdParam(req.params.id);
    created(res, await createNpc(campaignId, req.user!.id, req.body));
  })
);

storyRouter.patch(
  '/npcs/:id',
  requireAuth,
  validateBody(npcSchema.partial()),
  asyncHandler(async (req, res) => {
    const id = parseIdParam(req.params.id);
    ok(res, await updateNpc(id, req.user!.id, req.body));
  })
);

storyRouter.delete(
  '/npcs/:id',
  requireAuth,
  asyncHandler(async (req, res) => {
    const id = parseIdParam(req.params.id);
    await deleteNpc(id, req.user!.id);
    ok(res, { deleted: true });
  })
);

storyRouter.get(
  '/campaigns/:id/events',
  requireAuth,
  asyncHandler(async (req, res) => {
    const campaignId = parseIdParam(req.params.id);
    ok(res, await listEvents(campaignId, req.user!.id));
  })
);

storyRouter.post(
  '/campaigns/:id/events',
  requireAuth,
  validateBody(eventSchema),
  asyncHandler(async (req, res) => {
    const campaignId = parseIdParam(req.params.id);
    created(res, await createEvent(campaignId, req.user!.id, req.body));
  })
);

storyRouter.patch(
  '/events/:id',
  requireAuth,
  validateBody(eventSchema.partial()),
  asyncHandler(async (req, res) => {
    const id = parseIdParam(req.params.id);
    ok(res, await updateEvent(id, req.user!.id, req.body));
  })
);

storyRouter.get(
  '/campaigns/:id/notes',
  requireAuth,
  asyncHandler(async (req, res) => {
    const campaignId = parseIdParam(req.params.id);
    ok(res, await listGmNotes(campaignId, req.user!.id));
  })
);

storyRouter.post(
  '/campaigns/:id/notes',
  requireAuth,
  validateBody(noteSchema),
  asyncHandler(async (req, res) => {
    const campaignId = parseIdParam(req.params.id);
    created(res, await createGmNote(campaignId, req.user!.id, req.body));
  })
);

storyRouter.patch(
  '/notes/:id',
  requireAuth,
  validateBody(noteSchema.partial()),
  asyncHandler(async (req, res) => {
    const id = parseIdParam(req.params.id);
    ok(res, await updateGmNote(id, req.user!.id, req.body));
  })
);

storyRouter.delete(
  '/notes/:id',
  requireAuth,
  asyncHandler(async (req, res) => {
    const id = parseIdParam(req.params.id);
    await deleteGmNote(id, req.user!.id);
    ok(res, { deleted: true });
  })
);
