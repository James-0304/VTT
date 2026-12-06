import { Router } from 'express';
import { asyncHandler } from '../../lib/asyncHandler';
import { created, ok, parsePagination } from '../../lib/response';
import { Errors } from '../../lib/errors';
import { requireAuth } from '../../middleware/auth';
import { parseIdParam, validateBody } from '../../middleware/validate';
import { imageUpload, persistUploadedImage } from '../uploads/upload.middleware';
import {
  campaignStatusSchema,
  createCampaignSchema,
  createChapterSchema,
  recruitmentSchema,
  reorderChaptersSchema,
  updateCampaignSchema,
  updateChapterSchema,
  updateMemberSchema,
} from './campaigns.schema';
import {
  archiveCampaign,
  changeCampaignStatus,
  createCampaign,
  createChapter,
  deleteCampaign,
  deleteChapter,
  discoverCampaigns,
  getCampaignDetail,
  getCampaignProgress,
  getRecommendedCampaigns,
  leaveCampaign,
  listChapters,
  listMembers,
  listMyCampaigns,
  listMyFavorites,
  publishCampaign,
  removeMember,
  reorderChapters,
  setRecruitmentOpen,
  toggleFavorite,
  updateCampaign,
  updateCampaignCover,
  updateChapter,
  updateMember,
} from './campaigns.service';

export const campaignsRouter = Router();

campaignsRouter.get(
  '/campaigns',
  requireAuth,
  asyncHandler(async (req, res) => {
    const { page, pageSize, offset } = parsePagination(req.query);
    const result = await discoverCampaigns(req.user!.id, {
      q: typeof req.query.q === 'string' ? req.query.q.trim() : undefined,
      systemId: req.query.systemId ? Number(req.query.systemId) : undefined,
      genreId: req.query.genreId ? Number(req.query.genreId) : undefined,
      difficulty: typeof req.query.difficulty === 'string' ? req.query.difficulty : undefined,
      minSlots: req.query.minSlots ? Number(req.query.minSlots) : undefined,
      sort: req.query.sort === 'popular' ? 'popular' : 'recent',
      featured: req.query.featured === 'true',
      page,
      pageSize,
      offset,
    });
    ok(res, result.items, { page, pageSize, total: result.total });
  })
);

campaignsRouter.get(
  '/campaigns/recommended',
  requireAuth,
  asyncHandler(async (req, res) => {
    ok(res, await getRecommendedCampaigns(req.user!.id));
  })
);

campaignsRouter.get(
  '/me/favorites',
  requireAuth,
  asyncHandler(async (req, res) => {
    ok(res, await listMyFavorites(req.user!.id));
  })
);

campaignsRouter.get(
  '/me/campaigns',
  requireAuth,
  asyncHandler(async (req, res) => {
    const role = typeof req.query.role === 'string' ? req.query.role : undefined;
    const status = typeof req.query.status === 'string' ? req.query.status : undefined;
    ok(res, await listMyCampaigns(req.user!.id, role, status));
  })
);

campaignsRouter.get(
  '/campaigns/:id',
  requireAuth,
  asyncHandler(async (req, res) => {
    const id = parseIdParam(req.params.id);
    ok(res, await getCampaignDetail(id, req.user!.id));
  })
);

campaignsRouter.put(
  '/campaigns/:id/favorite',
  requireAuth,
  asyncHandler(async (req, res) => {
    const id = parseIdParam(req.params.id);
    ok(res, await toggleFavorite(req.user!.id, id, true));
  })
);

campaignsRouter.delete(
  '/campaigns/:id/favorite',
  requireAuth,
  asyncHandler(async (req, res) => {
    const id = parseIdParam(req.params.id);
    ok(res, await toggleFavorite(req.user!.id, id, false));
  })
);

campaignsRouter.post(
  '/campaigns',
  requireAuth,
  validateBody(createCampaignSchema),
  asyncHandler(async (req, res) => {
    created(res, await createCampaign(req.user!.id, req.body));
  })
);

campaignsRouter.patch(
  '/campaigns/:id',
  requireAuth,
  validateBody(updateCampaignSchema),
  asyncHandler(async (req, res) => {
    const id = parseIdParam(req.params.id);
    ok(res, await updateCampaign(id, req.user!.id, req.body));
  })
);

campaignsRouter.delete(
  '/campaigns/:id',
  requireAuth,
  asyncHandler(async (req, res) => {
    const id = parseIdParam(req.params.id);
    await deleteCampaign(id, req.user!.id);
    ok(res, { deleted: true });
  })
);

campaignsRouter.post(
  '/campaigns/:id/publish',
  requireAuth,
  asyncHandler(async (req, res) => {
    const id = parseIdParam(req.params.id);
    ok(res, await publishCampaign(id, req.user!.id));
  })
);

campaignsRouter.post(
  '/campaigns/:id/archive',
  requireAuth,
  asyncHandler(async (req, res) => {
    const id = parseIdParam(req.params.id);
    ok(res, await archiveCampaign(id, req.user!.id));
  })
);

campaignsRouter.patch(
  '/campaigns/:id/status',
  requireAuth,
  validateBody(campaignStatusSchema),
  asyncHandler(async (req, res) => {
    const id = parseIdParam(req.params.id);
    ok(res, await changeCampaignStatus(id, req.user!.id, req.body.status));
  })
);

campaignsRouter.patch(
  '/campaigns/:id/recruitment',
  requireAuth,
  validateBody(recruitmentSchema),
  asyncHandler(async (req, res) => {
    const id = parseIdParam(req.params.id);
    ok(res, await setRecruitmentOpen(id, req.user!.id, req.body.recruitmentOpen));
  })
);

campaignsRouter.post(
  '/campaigns/:id/cover',
  requireAuth,
  imageUpload.single('file'),
  asyncHandler(async (req, res) => {
    if (!req.file) {
      throw Errors.validation('Cover image file is required.', { file: 'Select an image file.' });
    }
    const id = parseIdParam(req.params.id);
    const coverUrl = await persistUploadedImage(req.file, `campaigns/${id}`);
    ok(res, await updateCampaignCover(id, req.user!.id, coverUrl));
  })
);

campaignsRouter.get(
  '/campaigns/:id/chapters',
  requireAuth,
  asyncHandler(async (req, res) => {
    const id = parseIdParam(req.params.id);
    ok(res, await listChapters(id, req.user!.id));
  })
);

campaignsRouter.post(
  '/campaigns/:id/chapters',
  requireAuth,
  validateBody(createChapterSchema),
  asyncHandler(async (req, res) => {
    const id = parseIdParam(req.params.id);
    created(res, await createChapter(id, req.user!.id, req.body));
  })
);

campaignsRouter.put(
  '/campaigns/:id/chapters/order',
  requireAuth,
  validateBody(reorderChaptersSchema),
  asyncHandler(async (req, res) => {
    const id = parseIdParam(req.params.id);
    ok(res, await reorderChapters(id, req.user!.id, req.body.chapterIds));
  })
);

campaignsRouter.patch(
  '/campaigns/:id/chapters/:chapterId',
  requireAuth,
  validateBody(updateChapterSchema),
  asyncHandler(async (req, res) => {
    const id = parseIdParam(req.params.id);
    const chapterId = parseIdParam(req.params.chapterId, 'chapterId');
    ok(res, await updateChapter(id, chapterId, req.user!.id, req.body));
  })
);

campaignsRouter.delete(
  '/campaigns/:id/chapters/:chapterId',
  requireAuth,
  asyncHandler(async (req, res) => {
    const id = parseIdParam(req.params.id);
    const chapterId = parseIdParam(req.params.chapterId, 'chapterId');
    await deleteChapter(id, chapterId, req.user!.id);
    ok(res, { deleted: true });
  })
);

campaignsRouter.get(
  '/campaigns/:id/members',
  requireAuth,
  asyncHandler(async (req, res) => {
    const id = parseIdParam(req.params.id);
    ok(res, await listMembers(id, req.user!.id));
  })
);

campaignsRouter.delete(
  '/campaigns/:id/members/:userId',
  requireAuth,
  asyncHandler(async (req, res) => {
    const id = parseIdParam(req.params.id);
    const targetUserId = parseIdParam(req.params.userId, 'userId');
    await removeMember(id, targetUserId, req.user!.id);
    ok(res, { removed: true });
  })
);

campaignsRouter.post(
  '/campaigns/:id/leave',
  requireAuth,
  asyncHandler(async (req, res) => {
    const id = parseIdParam(req.params.id);
    await leaveCampaign(id, req.user!.id);
    ok(res, { left: true });
  })
);

campaignsRouter.patch(
  '/campaigns/:id/members/:userId',
  requireAuth,
  validateBody(updateMemberSchema),
  asyncHandler(async (req, res) => {
    const id = parseIdParam(req.params.id);
    const targetUserId = parseIdParam(req.params.userId, 'userId');
    ok(res, await updateMember(id, targetUserId, req.user!.id, req.body));
  })
);

campaignsRouter.get(
  '/campaigns/:id/progress',
  requireAuth,
  asyncHandler(async (req, res) => {
    const id = parseIdParam(req.params.id);
    ok(res, await getCampaignProgress(id, req.user!.id));
  })
);
