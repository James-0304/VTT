import { Router } from 'express';
import { z } from 'zod';
import { asyncHandler } from '../../lib/asyncHandler';
import { created, ok } from '../../lib/response';
import { Errors } from '../../lib/errors';
import { requireAuth } from '../../middleware/auth';
import { parseIdParam, validateBody } from '../../middleware/validate';
import { imageUpload, persistUploadedImage } from '../uploads/upload.middleware';
import {
  assignQuest,
  changeQuestStatus,
  createQuest,
  deleteQuest,
  getQuestDetail,
  getQuestHistory,
  listCampaignQuests,
  listQuestRecords,
  markObjectiveProgress,
  publishQuest,
  replaceObjectives,
  replaceRewards,
  updateQuest,
  updateQuestImage,
} from './quests.service';

export const questsRouter = Router();

const createQuestSchema = z.object({
  chapterId: z.number().int().positive().nullable().optional(),
  title: z.string().trim().min(2).max(150),
  description: z.string().max(5000).nullable().optional(),
  storyBackground: z.string().max(5000).nullable().optional(),
  category: z.enum(['main', 'side', 'personal', 'bounty', 'mystery']).default('side'),
  difficulty: z.enum(['trivial', 'easy', 'moderate', 'hard', 'deadly']).default('moderate'),
  requirements: z.string().max(2000).nullable().optional(),
  deadlineAt: z.string().datetime().nullable().optional(),
  availability: z.enum(['hidden', 'board', 'assigned_only']).default('board'),
});

const updateQuestSchema = createQuestSchema.partial();

const publishQuestSchema = z.object({
  status: z.enum(['available', 'active']).optional(),
});

const statusSchema = z.object({
  status: z.enum(['available', 'active', 'completed', 'failed']),
});

const objectivesSchema = z.object({
  objectives: z
    .array(
      z.object({
        description: z.string().trim().min(1).max(500),
        isOptional: z.boolean().optional(),
      })
    )
    .max(30),
});

const rewardsSchema = z.object({
  rewards: z
    .array(
      z.object({
        type: z.enum(['xp', 'gold', 'item', 'text']),
        amount: z.number().int().min(0).nullable().optional(),
        label: z.string().max(150).nullable().optional(),
      })
    )
    .max(20),
});

const assignmentsSchema = z.object({
  scope: z.enum(['party', 'members']),
  memberIds: z.array(z.number().int().positive()).optional(),
});

const progressSchema = z.object({
  completed: z.boolean(),
  memberId: z.number().int().positive().optional(),
});

questsRouter.get(
  '/campaigns/:id/quests',
  requireAuth,
  asyncHandler(async (req, res) => {
    const campaignId = parseIdParam(req.params.id);
    const status = typeof req.query.status === 'string' ? req.query.status : undefined;
    ok(res, await listCampaignQuests(campaignId, req.user!.id, status));
  })
);

questsRouter.get(
  '/campaigns/:id/quests/records',
  requireAuth,
  asyncHandler(async (req, res) => {
    const campaignId = parseIdParam(req.params.id);
    ok(res, await listQuestRecords(campaignId, req.user!.id));
  })
);

questsRouter.get(
  '/quests/:id',
  requireAuth,
  asyncHandler(async (req, res) => {
    const id = parseIdParam(req.params.id);
    ok(res, await getQuestDetail(id, req.user!.id));
  })
);

questsRouter.post(
  '/campaigns/:id/quests',
  requireAuth,
  validateBody(createQuestSchema),
  asyncHandler(async (req, res) => {
    const campaignId = parseIdParam(req.params.id);
    created(res, await createQuest(campaignId, req.user!.id, req.body));
  })
);

questsRouter.patch(
  '/quests/:id',
  requireAuth,
  validateBody(updateQuestSchema),
  asyncHandler(async (req, res) => {
    const id = parseIdParam(req.params.id);
    ok(res, await updateQuest(id, req.user!.id, req.body));
  })
);

questsRouter.delete(
  '/quests/:id',
  requireAuth,
  asyncHandler(async (req, res) => {
    const id = parseIdParam(req.params.id);
    await deleteQuest(id, req.user!.id);
    ok(res, { deleted: true });
  })
);

questsRouter.post(
  '/quests/:id/image',
  requireAuth,
  imageUpload.single('file'),
  asyncHandler(async (req, res) => {
    if (!req.file) {
      throw Errors.validation('Image file is required.', { file: 'Select an image file.' });
    }
    const id = parseIdParam(req.params.id);
    const imageUrl = await persistUploadedImage(req.file, `quests/${id}`);
    ok(res, await updateQuestImage(id, req.user!.id, imageUrl));
  })
);

questsRouter.post(
  '/quests/:id/publish',
  requireAuth,
  validateBody(publishQuestSchema),
  asyncHandler(async (req, res) => {
    const id = parseIdParam(req.params.id);
    ok(res, await publishQuest(id, req.user!.id, req.body?.status ?? 'available'));
  })
);

questsRouter.patch(
  '/quests/:id/status',
  requireAuth,
  validateBody(statusSchema),
  asyncHandler(async (req, res) => {
    const id = parseIdParam(req.params.id);
    ok(res, await changeQuestStatus(id, req.user!.id, req.body.status));
  })
);

questsRouter.put(
  '/quests/:id/objectives',
  requireAuth,
  validateBody(objectivesSchema),
  asyncHandler(async (req, res) => {
    const id = parseIdParam(req.params.id);
    ok(res, await replaceObjectives(id, req.user!.id, req.body.objectives));
  })
);

questsRouter.put(
  '/quests/:id/rewards',
  requireAuth,
  validateBody(rewardsSchema),
  asyncHandler(async (req, res) => {
    const id = parseIdParam(req.params.id);
    ok(res, await replaceRewards(id, req.user!.id, req.body.rewards));
  })
);

questsRouter.put(
  '/quests/:id/assignments',
  requireAuth,
  validateBody(assignmentsSchema),
  asyncHandler(async (req, res) => {
    const id = parseIdParam(req.params.id);
    ok(res, await assignQuest(id, req.user!.id, req.body));
  })
);

questsRouter.patch(
  '/quests/:id/objectives/:objectiveId/progress',
  requireAuth,
  validateBody(progressSchema),
  asyncHandler(async (req, res) => {
    const id = parseIdParam(req.params.id);
    const objectiveId = parseIdParam(req.params.objectiveId, 'objectiveId');
    ok(res, await markObjectiveProgress(id, objectiveId, req.user!.id, req.body));
  })
);

questsRouter.get(
  '/quests/:id/history',
  requireAuth,
  asyncHandler(async (req, res) => {
    const id = parseIdParam(req.params.id);
    ok(res, await getQuestHistory(id, req.user!.id));
  })
);
