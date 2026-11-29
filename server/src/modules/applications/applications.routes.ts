import { Router } from 'express';
import { z } from 'zod';
import { asyncHandler } from '../../lib/asyncHandler';
import { created, ok } from '../../lib/response';
import { requireAuth } from '../../middleware/auth';
import { parseIdParam, validateBody } from '../../middleware/validate';
import {
  applyToCampaign,
  approveApplication,
  cancelApplication,
  createInvitation,
  listCampaignApplications,
  listCampaignInvitations,
  listMyApplications,
  listMyInvitations,
  listWaitlist,
  rejectApplication,
  respondInvitation,
} from './applications.service';

export const applicationsRouter = Router();

const applySchema = z.object({
  message: z.string().max(2000).nullable().optional(),
  characterId: z.number().int().positive().nullable().optional(),
});

const approveSchema = z.object({
  waitlistOnFull: z.boolean().optional(),
});

const rejectSchema = z.object({
  decisionNote: z.string().max(500).nullable().optional(),
});

const inviteSchema = z.object({
  inviteeId: z.number().int().positive().optional(),
  usernameOrEmail: z.string().trim().min(1).max(255).optional(),
  expiresInDays: z.number().int().min(1).max(30).optional(),
});

applicationsRouter.post(
  '/campaigns/:id/applications',
  requireAuth,
  validateBody(applySchema),
  asyncHandler(async (req, res) => {
    const campaignId = parseIdParam(req.params.id);
    created(res, await applyToCampaign(campaignId, req.user!.id, req.body));
  })
);

applicationsRouter.delete(
  '/applications/:id',
  requireAuth,
  asyncHandler(async (req, res) => {
    const id = parseIdParam(req.params.id);
    await cancelApplication(id, req.user!.id);
    ok(res, { cancelled: true });
  })
);

applicationsRouter.get(
  '/me/applications',
  requireAuth,
  asyncHandler(async (req, res) => {
    ok(res, await listMyApplications(req.user!.id));
  })
);

applicationsRouter.get(
  '/campaigns/:id/applications',
  requireAuth,
  asyncHandler(async (req, res) => {
    const campaignId = parseIdParam(req.params.id);
    const status = typeof req.query.status === 'string' ? req.query.status : undefined;
    ok(res, await listCampaignApplications(campaignId, req.user!.id, status));
  })
);

applicationsRouter.post(
  '/applications/:id/approve',
  requireAuth,
  validateBody(approveSchema),
  asyncHandler(async (req, res) => {
    const id = parseIdParam(req.params.id);
    ok(res, await approveApplication(id, req.user!.id, Boolean(req.body?.waitlistOnFull)));
  })
);

applicationsRouter.post(
  '/applications/:id/reject',
  requireAuth,
  validateBody(rejectSchema),
  asyncHandler(async (req, res) => {
    const id = parseIdParam(req.params.id);
    ok(res, await rejectApplication(id, req.user!.id, req.body?.decisionNote));
  })
);

applicationsRouter.get(
  '/campaigns/:id/waitlist',
  requireAuth,
  asyncHandler(async (req, res) => {
    const campaignId = parseIdParam(req.params.id);
    ok(res, await listWaitlist(campaignId, req.user!.id));
  })
);

applicationsRouter.post(
  '/campaigns/:id/invitations',
  requireAuth,
  validateBody(inviteSchema),
  asyncHandler(async (req, res) => {
    const campaignId = parseIdParam(req.params.id);
    created(res, await createInvitation(campaignId, req.user!.id, req.body));
  })
);

applicationsRouter.get(
  '/campaigns/:id/invitations',
  requireAuth,
  asyncHandler(async (req, res) => {
    const campaignId = parseIdParam(req.params.id);
    ok(res, await listCampaignInvitations(campaignId, req.user!.id));
  })
);

applicationsRouter.get(
  '/me/invitations',
  requireAuth,
  asyncHandler(async (req, res) => {
    ok(res, await listMyInvitations(req.user!.id));
  })
);

applicationsRouter.post(
  '/invitations/:id/accept',
  requireAuth,
  asyncHandler(async (req, res) => {
    const id = parseIdParam(req.params.id);
    ok(res, await respondInvitation(id, req.user!.id, true));
  })
);

applicationsRouter.post(
  '/invitations/:id/decline',
  requireAuth,
  asyncHandler(async (req, res) => {
    const id = parseIdParam(req.params.id);
    ok(res, await respondInvitation(id, req.user!.id, false));
  })
);
