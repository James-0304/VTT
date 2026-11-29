import { Router } from 'express';
import { z } from 'zod';
import { RowDataPacket } from 'mysql2/promise';
import { Parser as CsvParser } from 'json2csv';
import PDFDocument from 'pdfkit';
import { asyncHandler } from '../../lib/asyncHandler';
import { ok } from '../../lib/response';
import { execute, query } from '../../config/db';
import { requireAuth } from '../../middleware/auth';
import { parseIdParam, validateBody } from '../../middleware/validate';
import { requireCampaignMemberOrOwner, requireCampaignOwner } from '../../lib/permissions';
import { createNotification } from '../notifications/notifications.service';

export const reportsRouter = Router();

const announcementSchema = z.object({
  title: z.string().trim().min(1).max(150),
  body: z.string().min(1).max(10000),
  status: z.enum(['draft', 'published']).default('published'),
});

const gmMessageSchema = z.object({
  recipientIds: z.array(z.number().int().positive()).optional(),
  body: z.string().min(1).max(5000),
});

const reportSchema = z.object({
  campaignId: z.number().int().positive().nullable().optional(),
  targetType: z.enum(['user', 'post', 'comment', 'chat_message', 'campaign']),
  targetId: z.number().int().positive(),
  reason: z.string().trim().min(3).max(500),
});

reportsRouter.get(
  '/gm/dashboard',
  requireAuth,
  asyncHandler(async (req, res) => {
    const userId = req.user!.id;
    const [[counts]] = [
      await query<RowDataPacket[]>(
        `SELECT
           (SELECT COUNT(*) FROM campaigns WHERE owner_id = ? AND deleted_at IS NULL) AS total_campaigns,
           (SELECT COUNT(*) FROM applications a JOIN campaigns c ON c.id = a.campaign_id WHERE c.owner_id = ? AND c.deleted_at IS NULL AND a.status = 'pending') AS pending_applications,
           (SELECT COUNT(*) FROM character_reviews cr JOIN campaigns c ON c.id = cr.campaign_id WHERE c.owner_id = ? AND c.deleted_at IS NULL AND cr.status = 'pending') AS pending_character_reviews,
           (SELECT COUNT(*) FROM quests q JOIN campaigns c ON c.id = q.campaign_id WHERE c.owner_id = ? AND c.deleted_at IS NULL AND q.status IN ('available', 'active')) AS active_quests,
           (SELECT COUNT(*) FROM sessions s JOIN campaigns c ON c.id = s.campaign_id WHERE c.owner_id = ? AND c.deleted_at IS NULL AND s.status IN ('scheduled', 'live') AND s.starts_at >= UTC_TIMESTAMP()) AS upcoming_sessions`,
        [userId, userId, userId, userId, userId]
      ),
    ];

    const pendingApplications = await query<RowDataPacket[]>(
      `SELECT a.id, a.campaign_id, a.created_at, c.title AS campaign_title,
              u.username, p.display_name, ch.name AS character_name
       FROM applications a
       JOIN campaigns c ON c.id = a.campaign_id
       JOIN users u ON u.id = a.user_id
       JOIN profiles p ON p.user_id = u.id
       LEFT JOIN characters ch ON ch.id = a.character_id
       WHERE c.owner_id = ? AND c.deleted_at IS NULL AND a.status = 'pending'
       ORDER BY a.created_at ASC LIMIT 10`,
      [userId]
    );

    const upcomingSessions = await query<RowDataPacket[]>(
      `SELECT s.*, c.title AS campaign_title
       FROM sessions s
       JOIN campaigns c ON c.id = s.campaign_id
       WHERE c.owner_id = ? AND c.deleted_at IS NULL AND s.status IN ('scheduled', 'live', 'paused')
       ORDER BY s.starts_at ASC LIMIT 10`,
      [userId]
    );

    ok(res, { counts, pendingApplications, upcomingSessions });
  })
);

async function buildCampaignReport(campaignId: number, userId: number) {
  await requireCampaignOwner(campaignId, userId);

  const [[campaign]] = [
    await query<RowDataPacket[]>(
      `SELECT c.id, c.title, c.status, c.max_players, s.name AS system_name, g.name AS genre_name
       FROM campaigns c
       JOIN rpg_systems s ON s.id = c.system_id
       JOIN genres g ON g.id = c.genre_id
       WHERE c.id = ?`,
      [campaignId]
    ),
  ];

  const questSummary = await query<RowDataPacket[]>(
    `SELECT status, COUNT(*) AS count FROM quests WHERE campaign_id = ? GROUP BY status`,
    [campaignId]
  );

  const quests = await query<RowDataPacket[]>(
    `SELECT id, title, category, difficulty, status, published_at, closed_at
     FROM quests WHERE campaign_id = ? ORDER BY created_at DESC`,
    [campaignId]
  );

  const attendance = await query<RowDataPacket[]>(
    `SELECT u.username, p.display_name,
            SUM(CASE WHEN sat.status = 'present' THEN 1 ELSE 0 END) AS present_count,
            SUM(CASE WHEN sat.status = 'late' THEN 1 ELSE 0 END) AS late_count,
            SUM(CASE WHEN sat.status = 'absent' THEN 1 ELSE 0 END) AS absent_count
     FROM campaign_members cm
     JOIN users u ON u.id = cm.user_id
     JOIN profiles p ON p.user_id = u.id
     LEFT JOIN session_attendance sat ON sat.user_id = cm.user_id
       AND sat.session_id IN (SELECT id FROM sessions WHERE campaign_id = ?)
     WHERE cm.campaign_id = ? AND cm.status = 'active'
     GROUP BY u.id, u.username, p.display_name`,
    [campaignId, campaignId]
  );

  const [[sessionStats]] = [
    await query<RowDataPacket[]>(
      `SELECT COUNT(*) AS total_sessions,
              SUM(CASE WHEN status = 'ended' THEN 1 ELSE 0 END) AS ended_sessions
       FROM sessions WHERE campaign_id = ?`,
      [campaignId]
    ),
  ];

  return { campaign, questSummary, quests, attendance, sessionStats };
}

reportsRouter.get(
  '/gm/reports/campaigns/:id',
  requireAuth,
  asyncHandler(async (req, res) => {
    const campaignId = parseIdParam(req.params.id);
    ok(res, await buildCampaignReport(campaignId, req.user!.id));
  })
);

reportsRouter.get(
  '/gm/reports/campaigns/:id/export',
  requireAuth,
  asyncHandler(async (req, res) => {
    const campaignId = parseIdParam(req.params.id);
    const type = req.query.type === 'csv' ? 'csv' : 'pdf';
    const report = await buildCampaignReport(campaignId, req.user!.id);

    if (type === 'csv') {
      const parser = new CsvParser({
        fields: ['id', 'title', 'category', 'difficulty', 'status', 'published_at', 'closed_at'],
      });
      const csv = parser.parse(report.quests);
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="campaign-${campaignId}-quests.csv"`
      );
      res.send(csv);
      return;
    }

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="campaign-${campaignId}-report.pdf"`
    );
    const doc = new PDFDocument({ margin: 48 });
    doc.pipe(res);
    doc.fontSize(20).text(`QuestBoard Report: ${report.campaign.title}`);
    doc.moveDown(0.5);
    doc
      .fontSize(11)
      .text(
        `System: ${report.campaign.system_name} | Genre: ${report.campaign.genre_name} | Status: ${report.campaign.status}`
      );
    doc.moveDown();
    doc.fontSize(14).text('Quests');
    for (const q of report.quests) {
      doc.fontSize(10).text(`- [${q.status}] ${q.title} (${q.category}, ${q.difficulty})`);
    }
    doc.moveDown();
    doc.fontSize(14).text('Attendance');
    for (const a of report.attendance) {
      doc
        .fontSize(10)
        .text(
          `- ${a.display_name} (@${a.username}): Present ${a.present_count}, Late ${a.late_count}, Absent ${a.absent_count}`
        );
    }
    doc.end();
  })
);

reportsRouter.get(
  '/campaigns/:id/announcements',
  requireAuth,
  asyncHandler(async (req, res) => {
    const campaignId = parseIdParam(req.params.id);
    const access = await requireCampaignMemberOrOwner(campaignId, req.user!.id);
    const cond = access.isOwner ? '' : "AND status = 'published'";
    ok(
      res,
      await query<RowDataPacket[]>(
        `SELECT a.*, p.display_name AS author_name
         FROM announcements a
         JOIN profiles p ON p.user_id = a.author_id
         WHERE a.campaign_id = ? ${cond}
         ORDER BY COALESCE(a.published_at, NOW()) DESC, a.id DESC`,
        [campaignId]
      )
    );
  })
);

reportsRouter.post(
  '/campaigns/:id/announcements',
  requireAuth,
  validateBody(announcementSchema),
  asyncHandler(async (req, res) => {
    const campaignId = parseIdParam(req.params.id);
    await requireCampaignOwner(campaignId, req.user!.id);
    const resDb = await execute(
      `INSERT INTO announcements (campaign_id, author_id, title, body, status, published_at)
       VALUES (?, ?, ?, ?, ?, ${req.body.status === 'published' ? 'UTC_TIMESTAMP()' : 'NULL'})`,
      [campaignId, req.user!.id, req.body.title, req.body.body, req.body.status]
    );
    if (req.body.status === 'published') {
      const members = await query<RowDataPacket[]>(
        `SELECT user_id FROM campaign_members WHERE campaign_id = ? AND status = 'active'`,
        [campaignId]
      );
      for (const m of members) {
        await createNotification({
          userId: Number(m.user_id),
          type: 'announcement.published',
          title: req.body.title,
          body: req.body.body.slice(0, 200),
          linkPath: `/campaigns/${campaignId}/quests`,
        });
      }
    }
    const rows = await query<RowDataPacket[]>(`SELECT * FROM announcements WHERE id = ?`, [
      resDb.insertId,
    ]);
    res.status(201).json({ data: rows[0] });
  })
);

reportsRouter.post(
  '/campaigns/:id/messages',
  requireAuth,
  validateBody(gmMessageSchema),
  asyncHandler(async (req, res) => {
    const campaignId = parseIdParam(req.params.id);
    await requireCampaignOwner(campaignId, req.user!.id);
    let recipients: number[] = req.body.recipientIds ?? [];
    if (recipients.length === 0) {
      const members = await query<RowDataPacket[]>(
        `SELECT user_id FROM campaign_members WHERE campaign_id = ? AND status = 'active'`,
        [campaignId]
      );
      recipients = members.map((m) => Number(m.user_id));
    }
    for (const rid of recipients) {
      await execute(
        `INSERT INTO messages (sender_id, recipient_id, campaign_id, body) VALUES (?, ?, ?, ?)`,
        [req.user!.id, rid, campaignId, req.body.body]
      );
      await createNotification({
        userId: rid,
        type: 'gm.message',
        title: 'Message from your GM',
        body: req.body.body.slice(0, 200),
        linkPath: `/notifications`,
      });
    }
    ok(res, { sentCount: recipients.length });
  })
);

reportsRouter.post(
  '/reports',
  requireAuth,
  validateBody(reportSchema),
  asyncHandler(async (req, res) => {
    const resDb = await execute(
      `INSERT INTO reports (reporter_id, campaign_id, target_type, target_id, reason)
       VALUES (?, ?, ?, ?, ?)`,
      [
        req.user!.id,
        req.body.campaignId ?? null,
        req.body.targetType,
        req.body.targetId,
        req.body.reason,
      ]
    );
    const rows = await query<RowDataPacket[]>(`SELECT * FROM reports WHERE id = ?`, [
      resDb.insertId,
    ]);
    res.status(201).json({ data: rows[0] });
  })
);

reportsRouter.get(
  '/campaigns/:id/reports',
  requireAuth,
  asyncHandler(async (req, res) => {
    const campaignId = parseIdParam(req.params.id);
    await requireCampaignOwner(campaignId, req.user!.id);
    ok(
      res,
      await query<RowDataPacket[]>(
        `SELECT r.*, u.username AS reporter_username
         FROM reports r JOIN users u ON u.id = r.reporter_id
         WHERE r.campaign_id = ? ORDER BY r.created_at DESC`,
        [campaignId]
      )
    );
  })
);
