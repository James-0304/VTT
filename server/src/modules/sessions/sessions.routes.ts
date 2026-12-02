import { Router } from 'express';
import { z } from 'zod';
import { asyncHandler } from '../../lib/asyncHandler';
import { created, ok } from '../../lib/response';
import { requireAuth } from '../../middleware/auth';
import { parseIdParam, validateBody } from '../../middleware/validate';
import {
  cancelSession,
  createOrUpdateRoom,
  createSession,
  deleteRoom,
  generateRoomInviteCode,
  getMySchedule,
  getSessionChatHistory,
  getSessionDetail,
  getSessionRollHistory,
  joinRoomByInvite,
  listCampaignSessions,
  recordAttendance,
  rescheduleSession,
  saveSessionSummary,
  sendSessionEmailReminder,
  setAvailability,
  transitionSessionState,
} from './sessions.service';

export const sessionsRouter = Router();

const roomSchema = z.object({
  name: z.string().trim().min(1).max(100).optional(),
  password: z.string().max(100).nullable().optional(),
  requireApproval: z.boolean().optional(),
  chatLocked: z.boolean().optional(),
  activeSceneId: z.number().int().positive().nullable().optional(),
});

const joinRoomSchema = z.object({
  inviteCode: z.string().trim().min(4).max(20),
  password: z.string().max(100).nullable().optional(),
});

const createSessionSchema = z.object({
  title: z.string().trim().min(1).max(150),
  description: z.string().max(3000).nullable().optional(),
  startsAt: z.string().datetime(),
  endsAt: z.string().datetime(),
});

const rescheduleSchema = createSessionSchema.partial();

const availabilitySchema = z.object({
  response: z.enum(['yes', 'maybe', 'no']),
  note: z.string().max(255).nullable().optional(),
});

const attendanceSchema = z.object({
  records: z
    .array(
      z.object({
        userId: z.number().int().positive(),
        status: z.enum(['present', 'late', 'absent', 'excused']),
      })
    )
    .max(50),
});

const summarySchema = z.object({
  summary: z.string().max(10000),
});

sessionsRouter.post(
  '/campaigns/:id/room',
  requireAuth,
  validateBody(roomSchema),
  asyncHandler(async (req, res) => {
    const campaignId = parseIdParam(req.params.id);
    created(res, await createOrUpdateRoom(campaignId, req.user!.id, req.body, true));
  })
);

sessionsRouter.patch(
  '/campaigns/:id/room',
  requireAuth,
  validateBody(roomSchema),
  asyncHandler(async (req, res) => {
    const campaignId = parseIdParam(req.params.id);
    ok(res, await createOrUpdateRoom(campaignId, req.user!.id, req.body, false));
  })
);

sessionsRouter.delete(
  '/campaigns/:id/room',
  requireAuth,
  asyncHandler(async (req, res) => {
    const campaignId = parseIdParam(req.params.id);
    await deleteRoom(campaignId, req.user!.id);
    ok(res, { deleted: true });
  })
);

sessionsRouter.post(
  '/campaigns/:id/room/invite-link',
  requireAuth,
  asyncHandler(async (req, res) => {
    const campaignId = parseIdParam(req.params.id);
    ok(res, await generateRoomInviteCode(campaignId, req.user!.id));
  })
);

sessionsRouter.post(
  '/rooms/join',
  requireAuth,
  validateBody(joinRoomSchema),
  asyncHandler(async (req, res) => {
    ok(res, await joinRoomByInvite(req.user!.id, req.body.inviteCode, req.body.password));
  })
);

sessionsRouter.get(
  '/campaigns/:id/sessions',
  requireAuth,
  asyncHandler(async (req, res) => {
    const campaignId = parseIdParam(req.params.id);
    const from = typeof req.query.from === 'string' ? req.query.from : undefined;
    const to = typeof req.query.to === 'string' ? req.query.to : undefined;
    ok(res, await listCampaignSessions(campaignId, req.user!.id, from, to));
  })
);

sessionsRouter.post(
  '/campaigns/:id/sessions',
  requireAuth,
  validateBody(createSessionSchema),
  asyncHandler(async (req, res) => {
    const campaignId = parseIdParam(req.params.id);
    created(res, await createSession(campaignId, req.user!.id, req.body));
  })
);

sessionsRouter.get(
  '/me/schedule',
  requireAuth,
  asyncHandler(async (req, res) => {
    ok(res, await getMySchedule(req.user!.id));
  })
);

sessionsRouter.get(
  '/sessions/:id',
  requireAuth,
  asyncHandler(async (req, res) => {
    const id = parseIdParam(req.params.id);
    ok(res, await getSessionDetail(id, req.user!.id));
  })
);

sessionsRouter.patch(
  '/sessions/:id',
  requireAuth,
  validateBody(rescheduleSchema),
  asyncHandler(async (req, res) => {
    const id = parseIdParam(req.params.id);
    ok(res, await rescheduleSession(id, req.user!.id, req.body));
  })
);

sessionsRouter.delete(
  '/sessions/:id',
  requireAuth,
  asyncHandler(async (req, res) => {
    const id = parseIdParam(req.params.id);
    await cancelSession(id, req.user!.id);
    ok(res, { cancelled: true });
  })
);

for (const action of ['start', 'pause', 'resume', 'end'] as const) {
  sessionsRouter.post(
    `/sessions/:id/${action}`,
    requireAuth,
    asyncHandler(async (req, res) => {
      const id = parseIdParam(req.params.id);
      ok(res, await transitionSessionState(id, req.user!.id, action));
    })
  );
}

sessionsRouter.put(
  '/sessions/:id/availability',
  requireAuth,
  validateBody(availabilitySchema),
  asyncHandler(async (req, res) => {
    const id = parseIdParam(req.params.id);
    ok(res, await setAvailability(id, req.user!.id, req.body.response, req.body.note));
  })
);

sessionsRouter.put(
  '/sessions/:id/attendance',
  requireAuth,
  validateBody(attendanceSchema),
  asyncHandler(async (req, res) => {
    const id = parseIdParam(req.params.id);
    ok(res, await recordAttendance(id, req.user!.id, req.body.records));
  })
);

sessionsRouter.put(
  '/sessions/:id/summary',
  requireAuth,
  validateBody(summarySchema),
  asyncHandler(async (req, res) => {
    const id = parseIdParam(req.params.id);
    ok(res, await saveSessionSummary(id, req.user!.id, req.body.summary));
  })
);

sessionsRouter.post(
  '/sessions/:id/email-reminder',
  requireAuth,
  asyncHandler(async (req, res) => {
    const id = parseIdParam(req.params.id);
    const sendToParty = Boolean((req.body as { party?: boolean })?.party);
    ok(res, await sendSessionEmailReminder(id, req.user!.id, sendToParty));
  })
);

sessionsRouter.get(
  '/sessions/:id/chat',
  requireAuth,
  asyncHandler(async (req, res) => {
    const id = parseIdParam(req.params.id);
    const before = req.query.before ? Number(req.query.before) : undefined;
    const limit = req.query.limit ? Number(req.query.limit) : 50;
    ok(res, await getSessionChatHistory(id, req.user!.id, before, limit));
  })
);

sessionsRouter.get(
  '/sessions/:id/rolls',
  requireAuth,
  asyncHandler(async (req, res) => {
    const id = parseIdParam(req.params.id);
    const before = req.query.before ? Number(req.query.before) : undefined;
    const limit = req.query.limit ? Number(req.query.limit) : 50;
    ok(res, await getSessionRollHistory(id, req.user!.id, before, limit));
  })
);
