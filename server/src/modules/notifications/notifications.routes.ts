import { Router } from 'express';
import { asyncHandler } from '../../lib/asyncHandler';
import { ok } from '../../lib/response';
import { Errors } from '../../lib/errors';
import { requireAuth } from '../../middleware/auth';
import { parseIdParam } from '../../middleware/validate';
import {
  listUserNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from './notifications.service';

export const notificationsRouter = Router();

notificationsRouter.get(
  '/me/notifications',
  requireAuth,
  asyncHandler(async (req, res) => {
    const unread = req.query.unread === 'true';
    const page = Math.max(1, Number(req.query.page ?? 1) || 1);
    const pageSize = Math.min(50, Math.max(1, Number(req.query.pageSize ?? 20) || 20));
    const result = await listUserNotifications(
      req.user!.id,
      unread,
      pageSize,
      (page - 1) * pageSize
    );
    ok(res, result.items, {
      page,
      pageSize,
      total: result.total,
      unreadCount: result.unreadCount,
    });
  })
);

notificationsRouter.patch(
  '/me/notifications/:id/read',
  requireAuth,
  asyncHandler(async (req, res) => {
    const id = parseIdParam(req.params.id);
    const updated = await markNotificationRead(req.user!.id, id);
    if (!updated) {
      throw Errors.notFound('Notification not found.');
    }
    ok(res, { id, read: true });
  })
);

notificationsRouter.post(
  '/me/notifications/read-all',
  requireAuth,
  asyncHandler(async (req, res) => {
    const count = await markAllNotificationsRead(req.user!.id);
    ok(res, { markedRead: count });
  })
);
