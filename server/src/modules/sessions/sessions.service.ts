import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import { DbRow, execute, query, withTransaction } from '../../config/db';
import { Errors } from '../../lib/errors';
import { sendMail } from '../../lib/mailer';
import { requireCampaignMemberOrOwner, requireCampaignOwner } from '../../lib/permissions';
import { createNotification } from '../notifications/notifications.service';

export async function createOrUpdateRoom(
  campaignId: number,
  userId: number,
  input: {
    name?: string;
    password?: string | null;
    requireApproval?: boolean;
    chatLocked?: boolean;
    activeSceneId?: number | null;
  },
  isCreate: boolean
) {
  await requireCampaignOwner(campaignId, userId);

  const existing = await query<DbRow[]>(
    `SELECT * FROM game_rooms WHERE campaign_id = ?`,
    [campaignId]
  );

  const passwordHash =
    input.password === undefined
      ? undefined
      : input.password
      ? await bcrypt.hash(input.password, 10)
      : null;

  if (existing.length === 0) {
    if (!isCreate && !input.name) {
      throw Errors.notFound('Game room not found.');
    }
    const inviteCode = crypto.randomBytes(6).toString('hex').toUpperCase();
    const res = await execute(
      `INSERT INTO game_rooms (campaign_id, name, password_hash, invite_code, require_approval, active_scene_id, chat_locked)
       VALUES (?, ?, ?, ?, ?, ?, ?) RETURNING id`,
      [
        campaignId,
        input.name || 'Game Room',
        passwordHash ?? null,
        inviteCode,
        Boolean(input.requireApproval),
        input.activeSceneId ?? null,
        Boolean(input.chatLocked),
      ]
    );
    const rows = await query<DbRow[]>(`SELECT id, campaign_id, name, invite_code, require_approval, active_scene_id, chat_locked, (password_hash IS NOT NULL) AS has_password FROM game_rooms WHERE id = ?`, [
      res.insertId,
    ]);
    return rows[0];
  }

  const sets: string[] = [];
  const params: unknown[] = [];
  if (input.name !== undefined) {
    sets.push('name = ?');
    params.push(input.name);
  }
  if (passwordHash !== undefined) {
    sets.push('password_hash = ?');
    params.push(passwordHash);
  }
  if (input.requireApproval !== undefined) {
    sets.push('require_approval = ?');
    params.push(Boolean(input.requireApproval));
  }
  if (input.chatLocked !== undefined) {
    sets.push('chat_locked = ?');
    params.push(Boolean(input.chatLocked));
  }
  if (input.activeSceneId !== undefined) {
    sets.push('active_scene_id = ?');
    params.push(input.activeSceneId);
  }
  if (sets.length > 0) {
    params.push(campaignId);
    await execute(`UPDATE game_rooms SET ${sets.join(', ')} WHERE campaign_id = ?`, params);
  }

  const rows = await query<DbRow[]>(
    `SELECT id, campaign_id, name, invite_code, require_approval, active_scene_id, chat_locked, (password_hash IS NOT NULL) AS has_password
     FROM game_rooms WHERE campaign_id = ?`,
    [campaignId]
  );
  return rows[0];
}

export async function deleteRoom(campaignId: number, userId: number) {
  await requireCampaignOwner(campaignId, userId);
  await execute(`DELETE FROM game_rooms WHERE campaign_id = ?`, [campaignId]);
}

export async function generateRoomInviteCode(campaignId: number, userId: number) {
  await requireCampaignOwner(campaignId, userId);
  const code = crypto.randomBytes(6).toString('hex').toUpperCase();
  const res = await execute(`UPDATE game_rooms SET invite_code = ? WHERE campaign_id = ?`, [
    code,
    campaignId,
  ]);
  if (res.affectedRows === 0) throw Errors.notFound('Game room not found.');
  return { inviteCode: code };
}

export async function joinRoomByInvite(
  userId: number,
  inviteCode: string,
  password?: string | null
) {
  const rooms = await query<DbRow[]>(
    `SELECT * FROM game_rooms WHERE invite_code = ?`,
    [inviteCode.trim().toUpperCase()]
  );
  if (rooms.length === 0) throw Errors.notFound('Room invite code not found.');
  const room = rooms[0];

  await requireCampaignMemberOrOwner(Number(room.campaign_id), userId);

  if (room.password_hash) {
    if (!password || !(await bcrypt.compare(password, String(room.password_hash)))) {
      throw Errors.forbidden('INVALID_ROOM_PASSWORD', 'Incorrect room password.');
    }
  }

  const sessions = await query<DbRow[]>(
    `SELECT * FROM sessions WHERE campaign_id = ? AND status IN ('live', 'paused', 'scheduled')
     ORDER BY CASE status
       WHEN 'live' THEN 1
       WHEN 'paused' THEN 2
       WHEN 'scheduled' THEN 3
       ELSE 4
     END, starts_at ASC LIMIT 1`,
    [room.campaign_id]
  );

  return {
    room: {
      id: Number(room.id),
      campaignId: Number(room.campaign_id),
      name: room.name,
      activeSceneId: room.active_scene_id,
    },
    activeSession: sessions[0] ?? null,
  };
}

export async function listCampaignSessions(
  campaignId: number,
  userId: number,
  from?: string,
  to?: string
) {
  await requireCampaignMemberOrOwner(campaignId, userId);
  const conditions = ['s.campaign_id = ?'];
  const params: unknown[] = [userId, campaignId];
  if (from) {
    conditions.push('s.ends_at >= ?');
    params.push(new Date(from));
  }
  if (to) {
    conditions.push('s.starts_at <= ?');
    params.push(new Date(to));
  }
  return query<DbRow[]>(
    `SELECT s.*,
            (SELECT sa.response FROM session_availability sa WHERE sa.session_id = s.id AND sa.user_id = ?) AS my_availability
     FROM sessions s
     WHERE ${conditions.join(' AND ')}
     ORDER BY s.starts_at ASC`,
    params
  );
}

export async function createSession(
  campaignId: number,
  userId: number,
  input: {
    title: string;
    description?: string | null;
    startsAt: string;
    endsAt: string;
  }
) {
  await requireCampaignOwner(campaignId, userId);
  const start = new Date(input.startsAt);
  const end = new Date(input.endsAt);
  if (end <= start) {
    throw Errors.validation('End time must be after start time.', {
      endsAt: 'End time must be after start time.',
    });
  }

  const sessionId = await withTransaction(async (conn) => {
    // Ensure campaign has a room
    const rooms = await conn.query(
      `SELECT id FROM game_rooms WHERE campaign_id = ?`,
      [campaignId]
    );
    let roomId: number;
    if (rooms.length === 0) {
      const code = crypto.randomBytes(6).toString('hex').toUpperCase();
      const roomRes = await conn.execute(
        `INSERT INTO game_rooms (campaign_id, name, invite_code) VALUES (?, 'Game Room', ?) RETURNING id`,
        [campaignId, code]
      );
      roomId = roomRes.insertId;
    } else {
      roomId = Number(rooms[0].id);
    }

    const res = await conn.execute(
      `INSERT INTO sessions (campaign_id, room_id, title, description, starts_at, ends_at, status, created_by)
       VALUES (?, ?, ?, ?, ?, ?, 'scheduled', ?) RETURNING id`,
      [campaignId, roomId, input.title, input.description ?? null, start, end, userId]
    );
    const id = res.insertId;

    const r24 = new Date(start.getTime() - 24 * 3600 * 1000);
    const r1 = new Date(start.getTime() - 1 * 3600 * 1000);
    if (r24.getTime() > Date.now()) {
      await conn.execute(
        `INSERT INTO reminders (session_id, remind_at, kind) VALUES (?, ?, '24h')`,
        [id, r24]
      );
    }
    if (r1.getTime() > Date.now()) {
      await conn.execute(
        `INSERT INTO reminders (session_id, remind_at, kind) VALUES (?, ?, '1h')`,
        [id, r1]
      );
    }

    const members = await conn.query(
      `SELECT u.id AS user_id, u.email, p.notify_email, p.display_name
       FROM campaign_members cm
       JOIN users u ON u.id = cm.user_id
       LEFT JOIN profiles p ON p.user_id = u.id
       WHERE cm.campaign_id = ? AND cm.status = 'active'`,
      [campaignId]
    );
    for (const m of members) {
      await createNotification(
        {
          userId: Number(m.user_id),
          type: 'session.scheduled',
          title: 'New session scheduled',
          body: `${input.title} was scheduled.`,
          linkPath: `/schedule`,
        },
        conn
      );
    }
    return { id, members };
  });

  const startsAtText = start.toUTCString();
  for (const m of sessionId.members) {
    if (Boolean(m.notify_email ?? true) && m.email) {
      await sendMail(
        String(m.email),
        `[QuestBoard] Session Scheduled: ${input.title}`,
        `Hi ${m.display_name || 'Adventurer'},\n\nA new session "${input.title}" has been scheduled for ${startsAtText}.\n\nOpen QuestBoard -> Schedule to RSVP and receive reminders.`
      ).catch((err) => console.error('[sessions] schedule email error:', err));
    }
  }

  return getSessionDetail(sessionId.id, userId);
}

export async function getSessionDetail(
  sessionId: number,
  userId: number
): Promise<Record<string, any>> {
  const rows = await query<DbRow[]>(
    `SELECT s.*, c.title AS campaign_title, c.owner_id,
            p_owner.display_name AS owner_display_name, u_owner.username AS owner_username,
            gr.name AS room_name, gr.active_scene_id, gr.chat_locked
     FROM sessions s
     JOIN campaigns c ON c.id = s.campaign_id
     JOIN users u_owner ON u_owner.id = c.owner_id
     LEFT JOIN profiles p_owner ON p_owner.user_id = u_owner.id
     LEFT JOIN game_rooms gr ON gr.id = s.room_id
     WHERE s.id = ? AND c.deleted_at IS NULL`,
    [sessionId]
  );
  if (rows.length === 0) throw Errors.notFound('Session not found.');
  const session = rows[0];
  const access = await requireCampaignMemberOrOwner(Number(session.campaign_id), userId);

  const availability = await query<DbRow[]>(
    `SELECT sa.*, u.username, p.display_name, p.avatar_url
     FROM session_availability sa
     JOIN users u ON u.id = sa.user_id
     JOIN profiles p ON p.user_id = u.id
     WHERE sa.session_id = ?`,
    [sessionId]
  );
  const attendance = await query<DbRow[]>(
    `SELECT sat.*, u.username, p.display_name
     FROM session_attendance sat
     JOIN users u ON u.id = sat.user_id
     JOIN profiles p ON p.user_id = u.id
     WHERE sat.session_id = ?`,
    [sessionId]
  );

  let activeScene = null;
  if (session.active_scene_id) {
    const scenes = await query<DbRow[]>(`SELECT * FROM scenes WHERE id = ?`, [
      session.active_scene_id,
    ]);
    activeScene = scenes[0] ?? null;
  }

  return {
    ...session,
    isOwner: access.isOwner,
    activeScene,
    availability,
    attendance,
  };
}

export async function rescheduleSession(
  sessionId: number,
  userId: number,
  input: { title?: string; description?: string | null; startsAt?: string; endsAt?: string }
) {
  const existing = await getSessionDetail(sessionId, userId);
  await requireCampaignOwner(Number(existing.campaign_id), userId);

  const startsAt = input.startsAt ? new Date(input.startsAt) : new Date(existing.starts_at);
  const endsAt = input.endsAt ? new Date(input.endsAt) : new Date(existing.ends_at);
  if (endsAt <= startsAt) {
    throw Errors.validation('End time must be after start time.');
  }

  const timeChanged = Boolean(input.startsAt || input.endsAt);

  await withTransaction(async (conn) => {
    await conn.execute(
      `UPDATE sessions SET title = ?, description = ?, starts_at = ?, ends_at = ? WHERE id = ?`,
      [
        input.title ?? existing.title,
        input.description !== undefined ? input.description : existing.description,
        startsAt,
        endsAt,
        sessionId,
      ]
    );

    if (timeChanged) {
      // Reset confirmations and reminders per US-19
      await conn.execute(`DELETE FROM session_availability WHERE session_id = ?`, [sessionId]);
      await conn.execute(`DELETE FROM reminders WHERE session_id = ? AND sent_at IS NULL`, [
        sessionId,
      ]);

      const r24 = new Date(startsAt.getTime() - 24 * 3600 * 1000);
      const r1 = new Date(startsAt.getTime() - 1 * 3600 * 1000);
      if (r24.getTime() > Date.now()) {
        await conn.execute(
          `INSERT INTO reminders (session_id, remind_at, kind) VALUES (?, ?, '24h')`,
          [sessionId, r24]
        );
      }
      if (r1.getTime() > Date.now()) {
        await conn.execute(
          `INSERT INTO reminders (session_id, remind_at, kind) VALUES (?, ?, '1h')`,
          [sessionId, r1]
        );
      }

      const members = await conn.query(
        `SELECT user_id FROM campaign_members WHERE campaign_id = ? AND status = 'active'`,
        [existing.campaign_id]
      );
      for (const m of members) {
        await createNotification(
          {
            userId: Number(m.user_id),
            type: 'session.rescheduled',
            title: 'Session rescheduled',
            body: `${input.title ?? existing.title} was rescheduled. Please reconfirm your availability.`,
            linkPath: `/schedule`,
          },
          conn
        );
      }
    }
  });

  return getSessionDetail(sessionId, userId);
}

export async function cancelSession(sessionId: number, userId: number) {
  const existing = await getSessionDetail(sessionId, userId);
  await requireCampaignOwner(Number(existing.campaign_id), userId);

  await withTransaction(async (conn) => {
    await conn.execute(`UPDATE sessions SET status = 'cancelled' WHERE id = ?`, [sessionId]);
    await conn.execute(`DELETE FROM reminders WHERE session_id = ? AND sent_at IS NULL`, [
      sessionId,
    ]);
    const members = await conn.query(
      `SELECT user_id FROM campaign_members WHERE campaign_id = ? AND status = 'active'`,
      [existing.campaign_id]
    );
    for (const m of members) {
      await createNotification(
        {
          userId: Number(m.user_id),
          type: 'session.cancelled',
          title: 'Session cancelled',
          body: `${existing.title} has been cancelled.`,
          linkPath: `/schedule`,
        },
        conn
      );
    }
  });
}

export async function transitionSessionState(
  sessionId: number,
  userId: number,
  action: 'start' | 'pause' | 'resume' | 'end'
) {
  const existing = await getSessionDetail(sessionId, userId);
  await requireCampaignOwner(Number(existing.campaign_id), userId);

  const nextStatus =
    action === 'start' || action === 'resume'
      ? 'live'
      : action === 'pause'
      ? 'paused'
      : 'ended';

  await withTransaction(async (conn) => {
    if (action === 'start') {
      await conn.execute(
        `UPDATE sessions SET status = 'live', started_at = COALESCE(started_at, NOW()) WHERE id = ?`,
        [sessionId]
      );
    } else if (action === 'end') {
      await conn.execute(
        `UPDATE sessions SET status = 'ended', ended_at = NOW() WHERE id = ?`,
        [sessionId]
      );
      await conn.execute(`DELETE FROM reminders WHERE session_id = ? AND sent_at IS NULL`, [
        sessionId,
      ]);
    } else {
      await conn.execute(`UPDATE sessions SET status = ? WHERE id = ?`, [nextStatus, sessionId]);
    }
  });

  return getSessionDetail(sessionId, userId);
}

export async function setAvailability(
  sessionId: number,
  userId: number,
  response: 'yes' | 'maybe' | 'no',
  note?: string | null
) {
  await getSessionDetail(sessionId, userId);
  await execute(
    `INSERT INTO session_availability (session_id, user_id, response, note, responded_at)
     VALUES (?, ?, ?, ?, NOW())
     ON CONFLICT (session_id, user_id)
     DO UPDATE SET response = EXCLUDED.response, note = EXCLUDED.note, responded_at = NOW()`,
    [sessionId, userId, response, note ?? null]
  );
  return getSessionDetail(sessionId, userId);
}

export async function recordAttendance(
  sessionId: number,
  userId: number,
  records: Array<{ userId: number; status: 'present' | 'late' | 'absent' | 'excused' }>
) {
  const session = await getSessionDetail(sessionId, userId);
  await requireCampaignOwner(Number(session.campaign_id), userId);

  await withTransaction(async (conn) => {
    for (const r of records) {
      await conn.execute(
        `INSERT INTO session_attendance (session_id, user_id, status, recorded_by)
         VALUES (?, ?, ?, ?)
         ON CONFLICT (session_id, user_id)
         DO UPDATE SET status = EXCLUDED.status, recorded_by = EXCLUDED.recorded_by`,
        [sessionId, r.userId, r.status, userId]
      );
    }
  });

  return getSessionDetail(sessionId, userId);
}

export async function saveSessionSummary(sessionId: number, userId: number, summary: string) {
  const session = await getSessionDetail(sessionId, userId);
  await requireCampaignOwner(Number(session.campaign_id), userId);
  await execute(`UPDATE sessions SET summary = ? WHERE id = ?`, [summary, sessionId]);
  return getSessionDetail(sessionId, userId);
}

export async function sendSessionEmailReminder(
  sessionId: number,
  userId: number,
  sendToParty = false
) {
  const session = await getSessionDetail(sessionId, userId);
  const campaignId = Number(session.campaign_id);
  if (sendToParty) {
    await requireCampaignOwner(campaignId, userId);
  }

  const targetUsers = sendToParty
    ? await query<DbRow[]>(
        `SELECT u.id, u.email, p.notify_email, p.display_name
         FROM users u
         LEFT JOIN profiles p ON p.user_id = u.id
         WHERE u.id IN (
           SELECT user_id FROM campaign_members WHERE campaign_id = ? AND status = 'active'
           UNION
           SELECT owner_id FROM campaigns WHERE id = ?
         )`,
        [campaignId, campaignId]
      )
    : await query<DbRow[]>(
        `SELECT u.id, u.email, p.notify_email, p.display_name
         FROM users u
         LEFT JOIN profiles p ON p.user_id = u.id
         WHERE u.id = ?`,
        [userId]
      );

  const startsAt = new Date(session.starts_at).toUTCString();
  let emailedCount = 0;

  for (const u of targetUsers) {
    if (sendToParty && !Boolean(u.notify_email ?? true)) continue;
    if (!u.email) continue;
    await sendMail(
      String(u.email),
      `[QuestBoard] Session Reminder: ${session.title}`,
      `Hi ${u.display_name || 'Adventurer'},\n\nReminder for "${session.title}" in campaign "${session.campaign_title}".\nStarts: ${startsAt}\n\nOpen QuestBoard -> Schedule to confirm availability or enter the Game Room.`
    );
    emailedCount++;
  }

  return { sent: true, emailedCount, startsAt };
}

export async function getSessionChatHistory(
  sessionId: number,
  userId: number,
  before?: number,
  limit = 50
) {
  await getSessionDetail(sessionId, userId);
  const cursorCond = before ? 'AND cm.id < ?' : '';
  const whisperCond = "AND (cm.channel <> 'gm_whisper' OR cm.recipient_id = ? OR cm.user_id = ?)";

  const params: unknown[] = [sessionId, userId, userId];
  if (before) {
    params.push(before);
  }
  params.push(Math.min(limit, 50));

  const rows = await query<DbRow[]>(
    `SELECT cm.id, cm.session_id, cm.user_id, cm.character_id, cm.channel, cm.recipient_id,
            CASE WHEN cm.is_removed THEN '[message removed]' ELSE cm.body END AS body,
            cm.is_removed, cm.created_at,
            u.username, p.display_name, p.avatar_url,
            ch.name AS character_name,
            ru.username AS recipient_username, rp.display_name AS recipient_display_name
     FROM chat_messages cm
     JOIN users u ON u.id = cm.user_id
     JOIN profiles p ON p.user_id = u.id
     LEFT JOIN characters ch ON ch.id = cm.character_id
     LEFT JOIN users ru ON ru.id = cm.recipient_id
     LEFT JOIN profiles rp ON rp.user_id = ru.id
     WHERE cm.session_id = ? ${whisperCond} ${cursorCond}
     ORDER BY cm.id DESC
     LIMIT ?`,
    params
  );

  return rows.reverse();
}

export async function getSessionRollHistory(
  sessionId: number,
  userId: number,
  before?: number,
  limit = 50
) {
  const session = await getSessionDetail(sessionId, userId);
  const visCond = session.isOwner ? '' : "AND dr.visibility = 'public'";
  const cursorCond = before ? 'AND dr.id < ?' : '';
  const params: unknown[] = [sessionId];
  if (before) params.push(before);
  params.push(Math.min(limit, 50));

  const rows = await query<DbRow[]>(
    `SELECT dr.*, u.username, p.display_name, ch.name AS character_name
     FROM dice_rolls dr
     JOIN users u ON u.id = dr.user_id
     JOIN profiles p ON p.user_id = u.id
     LEFT JOIN characters ch ON ch.id = dr.character_id
     WHERE dr.session_id = ? ${visCond} ${cursorCond}
     ORDER BY dr.id DESC
     LIMIT ?`,
    params
  );

  return rows.reverse().map((r) => ({
    ...r,
    results: typeof r.results === 'string' ? JSON.parse(r.results) : r.results,
  }));
}

export async function getMySchedule(userId: number) {
  return query<DbRow[]>(
    `SELECT s.*, c.title AS campaign_title, (c.owner_id = ?) AS is_owner,
            sa.response AS my_availability
     FROM sessions s
     JOIN campaigns c ON c.id = s.campaign_id
     LEFT JOIN campaign_members cm ON cm.campaign_id = c.id AND cm.user_id = ? AND cm.status = 'active'
     LEFT JOIN session_availability sa ON sa.session_id = s.id AND sa.user_id = ?
     WHERE c.deleted_at IS NULL
       AND s.status <> 'cancelled'
       AND (c.owner_id = ? OR cm.id IS NOT NULL)
     ORDER BY s.starts_at ASC`,
    [userId, userId, userId, userId]
  );
}
