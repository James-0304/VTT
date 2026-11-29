import { ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import { execute, query, withTransaction } from '../../config/db';
import { Errors } from '../../lib/errors';
import { requireCampaignOwner } from '../../lib/permissions';
import { createNotification } from '../notifications/notifications.service';

export async function applyToCampaign(
  campaignId: number,
  userId: number,
  input: { message?: string | null; characterId?: number | null }
) {
  const campaigns = await query<RowDataPacket[]>(
    `SELECT id, owner_id, title, visibility, status, recruitment_open
     FROM campaigns WHERE id = ? AND deleted_at IS NULL`,
    [campaignId]
  );
  if (campaigns.length === 0) {
    throw Errors.notFound('Campaign not found.');
  }
  const campaign = campaigns[0];
  if (Number(campaign.owner_id) === userId) {
    throw Errors.conflict('OWNER_CANNOT_APPLY', 'You own this campaign.');
  }
  if (!campaign.recruitment_open || !['recruiting', 'active'].includes(campaign.status)) {
    throw Errors.conflict('RECRUITMENT_CLOSED', 'Recruitment for this campaign is closed.');
  }

  const existingMember = await query<RowDataPacket[]>(
    `SELECT 1 FROM campaign_members WHERE campaign_id = ? AND user_id = ? AND status = 'active'`,
    [campaignId, userId]
  );
  if (existingMember.length > 0) {
    throw Errors.conflict('ALREADY_MEMBER', 'You are already a member of this campaign.');
  }

  if (input.characterId) {
    const chars = await query<RowDataPacket[]>(
      `SELECT id FROM characters WHERE id = ? AND user_id = ? AND deleted_at IS NULL`,
      [input.characterId, userId]
    );
    if (chars.length === 0) {
      throw Errors.validation('Choose one of your own characters.', {
        characterId: 'Character not found.',
      });
    }
  }

  const res = await execute(
    `INSERT INTO applications (campaign_id, user_id, character_id, message, status)
     VALUES (?, ?, ?, ?, 'pending')`,
    [campaignId, userId, input.characterId ?? null, input.message ?? null]
  );

  await createNotification({
    userId: Number(campaign.owner_id),
    type: 'application.received',
    title: 'New campaign application',
    body: `A player applied to ${campaign.title}.`,
    linkPath: `/gm/players`,
  });

  const rows = await query<RowDataPacket[]>(`SELECT * FROM applications WHERE id = ?`, [
    res.insertId,
  ]);
  return rows[0];
}

export async function cancelApplication(applicationId: number, userId: number) {
  const res = await execute(
    `UPDATE applications SET status = 'cancelled', decided_at = UTC_TIMESTAMP()
     WHERE id = ? AND user_id = ? AND status IN ('pending', 'waitlisted')`,
    [applicationId, userId]
  );
  if (res.affectedRows === 0) {
    throw Errors.notFound('Open application not found.');
  }
}

export async function listMyApplications(userId: number) {
  return query<RowDataPacket[]>(
    `SELECT a.*, c.title AS campaign_title, c.status AS campaign_status,
            s.name AS system_name, ch.name AS character_name
     FROM applications a
     JOIN campaigns c ON c.id = a.campaign_id
     JOIN rpg_systems s ON s.id = c.system_id
     LEFT JOIN characters ch ON ch.id = a.character_id
     WHERE a.user_id = ?
     ORDER BY a.created_at DESC`,
    [userId]
  );
}

export async function listCampaignApplications(
  campaignId: number,
  userId: number,
  status?: string
) {
  await requireCampaignOwner(campaignId, userId);
  const statusCond = status ? 'AND a.status = ?' : '';
  const params: unknown[] = status ? [campaignId, status] : [campaignId];
  return query<RowDataPacket[]>(
    `SELECT a.*, u.username, p.display_name, p.avatar_url, p.experience,
            ch.name AS character_name, ch.class_role AS character_class, ch.level AS character_level
     FROM applications a
     JOIN users u ON u.id = a.user_id
     JOIN profiles p ON p.user_id = u.id
     LEFT JOIN characters ch ON ch.id = a.character_id
     WHERE a.campaign_id = ? ${statusCond}
     ORDER BY a.created_at ASC`,
    params
  );
}

/**
 * Approves an application inside a transaction with SELECT ... FOR UPDATE capacity locking.
 * If waitlistOnFull is true, places the applicant onto the waiting list instead of throwing 409.
 */
export async function approveApplication(
  applicationId: number,
  gmUserId: number,
  waitlistOnFull = false
) {
  return withTransaction(async (conn) => {
    const [apps] = await conn.execute<RowDataPacket[]>(
      `SELECT a.*, c.owner_id, c.title AS campaign_title, c.max_players
       FROM applications a
       JOIN campaigns c ON c.id = a.campaign_id
       WHERE a.id = ? AND c.deleted_at IS NULL
       FOR UPDATE`,
      [applicationId]
    );

    if (apps.length === 0) {
      throw Errors.notFound('Application not found.');
    }
    const app = apps[0];
    if (Number(app.owner_id) !== gmUserId) {
      throw Errors.forbidden('NOT_CAMPAIGN_OWNER', 'Only the campaign owner can review applications.');
    }
    if (!['pending', 'waitlisted'].includes(app.status)) {
      throw Errors.conflict('INVALID_APPLICATION_STATE', 'Application has already been decided.');
    }

    // Lock campaign row and count active members
    await conn.execute(`SELECT id FROM campaigns WHERE id = ? FOR UPDATE`, [app.campaign_id]);
    const [[countRow]] = await conn.execute<RowDataPacket[]>(
      `SELECT COUNT(*) AS cnt FROM campaign_members WHERE campaign_id = ? AND status = 'active'`,
      [app.campaign_id]
    );
    const activeCount = Number(countRow.cnt);

    if (activeCount >= Number(app.max_players)) {
      if (!waitlistOnFull) {
        throw Errors.conflict('CAMPAIGN_FULL', 'This campaign has no open slots.');
      }
      const [[posRow]] = await conn.execute<RowDataPacket[]>(
        `SELECT COALESCE(MAX(waitlist_position), 0) AS max_pos
         FROM applications WHERE campaign_id = ? AND status = 'waitlisted'`,
        [app.campaign_id]
      );
      const nextPos = Number(posRow.max_pos) + 1;
      await conn.execute(
        `UPDATE applications SET status = 'waitlisted', waitlist_position = ?, decided_at = UTC_TIMESTAMP() WHERE id = ?`,
        [nextPos, applicationId]
      );
      await createNotification(
        {
          userId: Number(app.user_id),
          type: 'application.waitlisted',
          title: 'Added to campaign waitlist',
          body: `${app.campaign_title} is currently full. You are #${nextPos} on the waitlist.`,
          linkPath: `/discover/${app.campaign_id}`,
        },
        conn
      );
      const [updated] = await conn.execute<RowDataPacket[]>(
        `SELECT * FROM applications WHERE id = ?`,
        [applicationId]
      );
      return updated[0];
    }

    await conn.execute(
      `UPDATE applications SET status = 'approved', waitlist_position = NULL, decided_at = UTC_TIMESTAMP() WHERE id = ?`,
      [applicationId]
    );

    await conn.execute(
      `INSERT INTO campaign_members (campaign_id, user_id, role, character_id, status)
       VALUES (?, ?, 'player', ?, 'active')
       ON DUPLICATE KEY UPDATE status = 'active', character_id = COALESCE(VALUES(character_id), character_id), left_at = NULL`,
      [app.campaign_id, app.user_id, app.character_id ?? null]
    );

    if (app.character_id) {
      await conn.execute(
        `INSERT INTO character_reviews (campaign_id, character_id, reviewer_id, status, reviewed_at)
         VALUES (?, ?, ?, 'pending', NULL)`,
        [app.campaign_id, app.character_id, gmUserId]
      );
    }

    await createNotification(
      {
        userId: Number(app.user_id),
        type: 'application.approved',
        title: 'Application approved',
        body: `You joined ${app.campaign_title}.`,
        linkPath: `/campaigns/${app.campaign_id}/quests`,
      },
      conn
    );

    const [updated] = await conn.execute<RowDataPacket[]>(
      `SELECT * FROM applications WHERE id = ?`,
      [applicationId]
    );
    return updated[0];
  });
}

export async function rejectApplication(
  applicationId: number,
  gmUserId: number,
  decisionNote?: string | null
) {
  const rows = await query<RowDataPacket[]>(
    `SELECT a.*, c.owner_id, c.title AS campaign_title
     FROM applications a JOIN campaigns c ON c.id = a.campaign_id
     WHERE a.id = ? AND c.deleted_at IS NULL`,
    [applicationId]
  );
  if (rows.length === 0) throw Errors.notFound('Application not found.');
  const app = rows[0];
  if (Number(app.owner_id) !== gmUserId) {
    throw Errors.forbidden('NOT_CAMPAIGN_OWNER', 'Only the campaign owner can reject applications.');
  }
  if (!['pending', 'waitlisted'].includes(app.status)) {
    throw Errors.conflict('INVALID_APPLICATION_STATE', 'Application has already been decided.');
  }

  await execute(
    `UPDATE applications SET status = 'rejected', waitlist_position = NULL, decision_note = ?, decided_at = UTC_TIMESTAMP() WHERE id = ?`,
    [decisionNote ?? null, applicationId]
  );

  await createNotification({
    userId: Number(app.user_id),
    type: 'application.rejected',
    title: 'Application update',
    body: decisionNote
      ? `Your application to ${app.campaign_title} was declined: ${decisionNote}`
      : `Your application to ${app.campaign_title} was declined.`,
    linkPath: `/discover`,
  });

  const updated = await query<RowDataPacket[]>(`SELECT * FROM applications WHERE id = ?`, [
    applicationId,
  ]);
  return updated[0];
}

export async function listWaitlist(campaignId: number, userId: number) {
  await requireCampaignOwner(campaignId, userId);
  return query<RowDataPacket[]>(
    `SELECT a.*, u.username, p.display_name, p.avatar_url
     FROM applications a
     JOIN users u ON u.id = a.user_id
     JOIN profiles p ON p.user_id = u.id
     WHERE a.campaign_id = ? AND a.status = 'waitlisted'
     ORDER BY a.waitlist_position ASC, a.created_at ASC`,
    [campaignId]
  );
}

export async function createInvitation(
  campaignId: number,
  gmUserId: number,
  input: { inviteeId?: number; usernameOrEmail?: string; expiresInDays?: number }
) {
  const access = await requireCampaignOwner(campaignId, gmUserId);

  let inviteeId = input.inviteeId;
  if (!inviteeId && input.usernameOrEmail) {
    const key = input.usernameOrEmail.trim();
    const found = await query<RowDataPacket[]>(
      `SELECT id FROM users WHERE (email = ? OR username = ?) AND deleted_at IS NULL LIMIT 1`,
      [key.toLowerCase(), key]
    );
    if (found.length === 0) {
      throw Errors.notFound('User to invite was not found.');
    }
    inviteeId = Number(found[0].id);
  }

  if (!inviteeId) {
    throw Errors.validation('Provide inviteeId or usernameOrEmail.');
  }

  const expiresAt = input.expiresInDays
    ? new Date(Date.now() + input.expiresInDays * 24 * 3600 * 1000)
    : new Date(Date.now() + 7 * 24 * 3600 * 1000);

  const res = await execute(
    `INSERT INTO invitations (campaign_id, invitee_id, invited_by, status, expires_at)
     VALUES (?, ?, ?, 'pending', ?)`,
    [campaignId, inviteeId, gmUserId, expiresAt]
  );

  const [[camp]] = [
    await query<RowDataPacket[]>(`SELECT title FROM campaigns WHERE id = ?`, [access.campaignId]),
  ];

  await createNotification({
    userId: inviteeId,
    type: 'invitation.received',
    title: 'Campaign invitation',
    body: `You were invited to join ${camp.title}.`,
    linkPath: `/campaigns`,
  });

  const rows = await query<RowDataPacket[]>(`SELECT * FROM invitations WHERE id = ?`, [
    res.insertId,
  ]);
  return rows[0];
}

export async function listCampaignInvitations(campaignId: number, userId: number) {
  await requireCampaignOwner(campaignId, userId);
  return query<RowDataPacket[]>(
    `SELECT i.*, u.username, p.display_name
     FROM invitations i
     JOIN users u ON u.id = i.invitee_id
     JOIN profiles p ON p.user_id = u.id
     WHERE i.campaign_id = ?
     ORDER BY i.created_at DESC`,
    [campaignId]
  );
}

export async function listMyInvitations(userId: number) {
  return query<RowDataPacket[]>(
    `SELECT i.*, c.title AS campaign_title, s.name AS system_name, p.display_name AS invited_by_name
     FROM invitations i
     JOIN campaigns c ON c.id = i.campaign_id
     JOIN rpg_systems s ON s.id = c.system_id
     JOIN profiles p ON p.user_id = i.invited_by
     WHERE i.invitee_id = ? AND c.deleted_at IS NULL
     ORDER BY i.created_at DESC`,
    [userId]
  );
}

export async function respondInvitation(
  invitationId: number,
  userId: number,
  accept: boolean
) {
  return withTransaction(async (conn) => {
    const [rows] = await conn.execute<RowDataPacket[]>(
      `SELECT i.*, c.max_players, c.title AS campaign_title
       FROM invitations i
       JOIN campaigns c ON c.id = i.campaign_id
       WHERE i.id = ? AND i.invitee_id = ?
       FOR UPDATE`,
      [invitationId, userId]
    );
    if (rows.length === 0) throw Errors.notFound('Invitation not found.');
    const inv = rows[0];
    if (inv.status !== 'pending') {
      throw Errors.conflict('INVALID_INVITATION_STATE', 'Invitation is no longer pending.');
    }
    if (inv.expires_at && new Date(inv.expires_at).getTime() <= Date.now()) {
      await conn.execute(`UPDATE invitations SET status = 'expired' WHERE id = ?`, [invitationId]);
      throw Errors.conflict('INVITATION_EXPIRED', 'Invitation has expired.');
    }

    if (!accept) {
      await conn.execute(
        `UPDATE invitations SET status = 'declined', responded_at = UTC_TIMESTAMP() WHERE id = ?`,
        [invitationId]
      );
      return { id: invitationId, status: 'declined' };
    }

    await conn.execute(`SELECT id FROM campaigns WHERE id = ? FOR UPDATE`, [inv.campaign_id]);
    const [[countRow]] = await conn.execute<RowDataPacket[]>(
      `SELECT COUNT(*) AS cnt FROM campaign_members WHERE campaign_id = ? AND status = 'active'`,
      [inv.campaign_id]
    );
    if (Number(countRow.cnt) >= Number(inv.max_players)) {
      throw Errors.conflict('CAMPAIGN_FULL', 'This campaign has no open slots.');
    }

    await conn.execute(
      `UPDATE invitations SET status = 'accepted', responded_at = UTC_TIMESTAMP() WHERE id = ?`,
      [invitationId]
    );
    await conn.execute(
      `INSERT INTO campaign_members (campaign_id, user_id, role, status)
       VALUES (?, ?, 'player', 'active')
       ON DUPLICATE KEY UPDATE status = 'active', left_at = NULL`,
      [inv.campaign_id, userId]
    );

    return { id: invitationId, status: 'accepted', campaignId: Number(inv.campaign_id) };
  });
}
