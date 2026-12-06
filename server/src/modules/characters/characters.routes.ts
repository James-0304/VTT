import { Router } from 'express';
import { z } from 'zod';
import { asyncHandler } from '../../lib/asyncHandler';
import { created, ok } from '../../lib/response';
import { Errors } from '../../lib/errors';
import { requireAuth } from '../../middleware/auth';
import { parseIdParam, validateBody } from '../../middleware/validate';
import { imageUpload, persistUploadedImage } from '../uploads/upload.middleware';
import {
  awardCharacterXp,
  createCharacter,
  deleteCharacter,
  duplicateCharacter,
  getCharacterDetail,
  listCampaignCharacters,
  listMyCharacters,
  replaceAttributes,
  replaceItems,
  replaceSkills,
  reviewCharacter,
  updateCharacter,
  updateCharacterPortrait,
} from './characters.service';

export const charactersRouter = Router();

const createCharacterSchema = z.object({
  systemId: z.number().int().positive(),
  name: z.string().trim().min(1, 'Character name is required.').max(100),
  classRole: z.string().max(80).nullable().optional(),
  background: z.string().max(5000).nullable().optional(),
  level: z.number().int().min(1).max(100).optional(),
  experience: z.number().int().min(0).optional(),
  isTemplate: z.boolean().optional(),
});

const updateCharacterSchema = createCharacterSchema.partial();

const attributesSchema = z.object({
  attributes: z
    .array(
      z.object({
        key: z.string().trim().min(1).max(40),
        value: z.number().int().min(-100).max(1000),
      })
    )
    .max(40),
});

const skillsSchema = z.object({
  skills: z
    .array(
      z.object({
        name: z.string().trim().min(1).max(80),
        kind: z.enum(['skill', 'ability', 'spell', 'feature']).default('skill'),
        rankValue: z.number().int().nullable().optional(),
        description: z.string().max(1000).nullable().optional(),
      })
    )
    .max(100),
});

const itemsSchema = z.object({
  items: z
    .array(
      z.object({
        name: z.string().trim().min(1).max(100),
        quantity: z.number().int().min(1).max(10000).default(1),
        description: z.string().max(1000).nullable().optional(),
      })
    )
    .max(200),
});

const xpSchema = z.object({
  amount: z.number().int().min(-100000).max(100000),
});

const reviewSchema = z.object({
  status: z.enum(['approved', 'rejected', 'revision_requested']),
  comment: z.string().max(2000).nullable().optional(),
  restrictions: z.string().max(1000).nullable().optional(),
});

charactersRouter.get(
  '/me/characters',
  requireAuth,
  asyncHandler(async (req, res) => {
    ok(res, await listMyCharacters(req.user!.id));
  })
);

charactersRouter.post(
  '/me/characters',
  requireAuth,
  validateBody(createCharacterSchema),
  asyncHandler(async (req, res) => {
    created(res, await createCharacter(req.user!.id, req.body));
  })
);

charactersRouter.get(
  '/characters/:id',
  requireAuth,
  asyncHandler(async (req, res) => {
    const id = parseIdParam(req.params.id);
    ok(res, await getCharacterDetail(id, req.user!.id));
  })
);

charactersRouter.patch(
  '/characters/:id',
  requireAuth,
  validateBody(updateCharacterSchema),
  asyncHandler(async (req, res) => {
    const id = parseIdParam(req.params.id);
    ok(res, await updateCharacter(id, req.user!.id, req.body));
  })
);

charactersRouter.delete(
  '/characters/:id',
  requireAuth,
  asyncHandler(async (req, res) => {
    const id = parseIdParam(req.params.id);
    await deleteCharacter(id, req.user!.id);
    ok(res, { deleted: true });
  })
);

charactersRouter.post(
  '/characters/:id/portrait',
  requireAuth,
  imageUpload.single('file'),
  asyncHandler(async (req, res) => {
    if (!req.file) {
      throw Errors.validation('Portrait image file is required.', { file: 'Select an image file.' });
    }
    const id = parseIdParam(req.params.id);
    const portraitUrl = await persistUploadedImage(req.file, `characters/${id}`);
    ok(res, await updateCharacterPortrait(id, req.user!.id, portraitUrl));
  })
);

charactersRouter.post(
  '/characters/:id/duplicate',
  requireAuth,
  asyncHandler(async (req, res) => {
    const id = parseIdParam(req.params.id);
    created(res, await duplicateCharacter(id, req.user!.id));
  })
);

charactersRouter.put(
  '/characters/:id/attributes',
  requireAuth,
  validateBody(attributesSchema),
  asyncHandler(async (req, res) => {
    const id = parseIdParam(req.params.id);
    ok(res, await replaceAttributes(id, req.user!.id, req.body.attributes));
  })
);

charactersRouter.put(
  '/characters/:id/skills',
  requireAuth,
  validateBody(skillsSchema),
  asyncHandler(async (req, res) => {
    const id = parseIdParam(req.params.id);
    ok(res, await replaceSkills(id, req.user!.id, req.body.skills));
  })
);

charactersRouter.put(
  '/characters/:id/items',
  requireAuth,
  validateBody(itemsSchema),
  asyncHandler(async (req, res) => {
    const id = parseIdParam(req.params.id);
    ok(res, await replaceItems(id, req.user!.id, req.body.items));
  })
);

charactersRouter.post(
  '/characters/:id/xp',
  requireAuth,
  validateBody(xpSchema),
  asyncHandler(async (req, res) => {
    const id = parseIdParam(req.params.id);
    ok(res, await awardCharacterXp(id, req.user!.id, req.body.amount));
  })
);

charactersRouter.get(
  '/campaigns/:id/characters',
  requireAuth,
  asyncHandler(async (req, res) => {
    const campaignId = parseIdParam(req.params.id);
    ok(res, await listCampaignCharacters(campaignId, req.user!.id));
  })
);

charactersRouter.post(
  '/campaigns/:id/characters/:characterId/review',
  requireAuth,
  validateBody(reviewSchema),
  asyncHandler(async (req, res) => {
    const campaignId = parseIdParam(req.params.id);
    const characterId = parseIdParam(req.params.characterId, 'characterId');
    created(res, await reviewCharacter(campaignId, characterId, req.user!.id, req.body));
  })
);
