import { ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import { execute, query, withTransaction } from '../../config/db';
import { Errors } from '../../lib/errors';
import { requireCampaignMemberOrOwner, requireCampaignOwner } from '../../lib/permissions';

export interface DiscoverQuery {
  q?: string;
  systemId?: number;
  genreId?: number;
  difficulty?: string;
  minSlots?: number;
  sort?: 'popular' | 'recent';
  featured?: boolean;
  page: number;
  pageSize: number;
  offset: number;
}

export async function discoverCampaigns(userId: number, filters: DiscoverQuery) {
  const conditions: string[] = [
    'c.deleted_at IS NULL',
    "c.visibility = 'public'",
    "c.status IN ('recruiting', 'active')",
  ];
  const params: unknown[] = [];

  if (filters.q) {
    conditions.push('(c.title LIKE ? OR c.description LIKE ?)');
    const like = `%${filters.q}%`;
    params.push(like, like);
  }
  if (filters.systemId) {
    conditions.push('c.system_id = ?');
    params.push(filters.systemId);
  }
  if (filters.genreId) {
    conditions.push('c.genre_id = ?');
    params.push(filters.genreId);
  }
  if (filters.difficulty) {
    conditions.push('c.difficulty = ?');
    params.push(filters.difficulty);
  }
  if (filters.featured) {
    conditions.push('c.is_featured = 1');
  }

  const whereSql = conditions.join(' AND ');
  const havingSql =
    filters.minSlots !== undefined && filters.minSlots > 0
      ? 'HAVING open_slots >= ?'
      : '';

  const orderBy =
    filters.sort === 'popular'
      ? 'popularity_score DESC, c.created_at DESC'
      : 'c.published_at DESC, c.created_at DESC';

  const selectSql = `
    SELECT c.id, c.owner_id, c.title, c.description, c.cover_url, c.system_id, c.genre_id,
           c.difficulty, c.max_players, c.preferred_experience, c.visibility, c.status,
           c.recruitment_open, c.is_featured, c.published_at, c.created_at,
           s.name AS system_name, s.slug AS system_slug,
           g.name AS genre_name, g.slug AS genre_slug,
           u.username AS owner_username, p.display_name AS owner_display_name,
           (SELECT COUNT(*) FROM campaign_members cm WHERE cm.campaign_id = c.id AND cm.status = 'active') AS member_count,
           GREATEST(0, CAST(c.max_players AS SIGNED) - (SELECT COUNT(*) FROM campaign_members cm WHERE cm.campaign_id = c.id AND cm.status = 'active')) AS open_slots,
           (SELECT COUNT(*) FROM favorites f WHERE f.campaign_id = c.id) AS favorite_count,
           ((SELECT COUNT(*) FROM favorites f WHERE f.campaign_id = c.id) +
            (SELECT COUNT(*) FROM campaign_members cm WHERE cm.campaign_id = c.id AND cm.status = 'active')) AS popularity_score,
           EXISTS(SELECT 1 FROM favorites f2 WHERE f2.campaign_id = c.id AND f2.user_id = ?) AS is_favorite
    FROM campaigns c
    JOIN rpg_systems s ON s.id = c.system_id
    JOIN genres g ON g.id = c.genre_id
    JOIN users u ON u.id = c.owner_id
    JOIN profiles p ON p.user_id = u.id
    WHERE ${whereSql}
    ${havingSql}
    ORDER BY ${orderBy}
    LIMIT ? OFFSET ?`;

  const rowParams = [
    userId,
    ...params,
    ...(filters.minSlots && filters.minSlots > 0 ? [filters.minSlots] : []),
    filters.pageSize,
    filters.offset,
  ];
  const items = await query<RowDataPacket[]>(selectSql, rowParams);

  const countSql = `
    SELECT COUNT(*) AS total FROM (
      SELECT c.id,
             GREATEST(0, CAST(c.max_players AS SIGNED) - (SELECT COUNT(*) FROM campaign_members cm WHERE cm.campaign_id = c.id AND cm.status = 'active')) AS open_slots
      FROM campaigns c
      WHERE ${whereSql}
      ${havingSql}
    ) sub`;
  const countParams = [
    ...params,
    ...(filters.minSlots && filters.minSlots > 0 ? [filters.minSlots] : []),
  ];
  const [[countRow]] = [await query<RowDataPacket[]>(countSql, countParams)];

  return { items, total: Number(countRow.total) };
}

export async function getCampaignDetail(campaignId: number, userId: number) {
  const rows = await query<RowDataPacket[]>(
    `SELECT c.*, s.name AS system_name, s.slug AS system_slug,
            g.name AS genre_name, g.slug AS genre_slug,
            u.username AS owner_username, p.display_name AS owner_display_name, p.avatar_url AS owner_avatar_url,
            (SELECT COUNT(*) FROM campaign_members cm WHERE cm.campaign_id = c.id AND cm.status = 'active') AS member_count,
            GREATEST(0, CAST(c.max_players AS SIGNED) - (SELECT COUNT(*) FROM campaign_members cm WHERE cm.campaign_id = c.id AND cm.status = 'active')) AS open_slots,
            EXISTS(SELECT 1 FROM favorites f WHERE f.campaign_id = c.id AND f.user_id = ?) AS is_favorite
     FROM campaigns c
     JOIN rpg_systems s ON s.id = c.system_id
     JOIN genres g ON g.id = c.genre_id
     JOIN users u ON u.id = c.owner_id
     JOIN profiles p ON p.user_id = u.id
     WHERE c.id = ? AND c.deleted_at IS NULL`,
    [userId, campaignId]
  );

  if (rows.length === 0) {
    throw Errors.notFound('Campaign not found.');
  }

  const campaign = rows[0];
  const isOwner = Number(campaign.owner_id) === userId;

  const membership = await query<RowDataPacket[]>(
    `SELECT id, role, character_id, status FROM campaign_members WHERE campaign_id = ? AND user_id = ? AND status = 'active'`,
    [campaignId, userId]
  );
  const isMember = membership.length > 0;

  if (campaign.visibility === 'private' && !isOwner && !isMember) {
    const invited = await query<RowDataPacket[]>(
      `SELECT 1 FROM invitations WHERE campaign_id = ? AND invitee_id = ? AND status = 'pending' LIMIT 1`,
      [campaignId, userId]
    );
    if (invited.length === 0) {
      throw Errors.notFound('Campaign not found.');
    }
  }

  if (campaign.status === 'draft' && !isOwner) {
    throw Errors.notFound('Campaign not found.');
  }

  const chapters = await query<RowDataPacket[]>(
    `SELECT id, title, summary, position, status FROM chapters WHERE campaign_id = ? ORDER BY position ASC`,
    [campaignId]
  );

  const myApplication = await query<RowDataPacket[]>(
    `SELECT id, status, waitlist_position, character_id, created_at
     FROM applications
     WHERE campaign_id = ? AND user_id = ? AND status IN ('pending', 'waitlisted')
     LIMIT 1`,
    [campaignId, userId]
  );

  return {
    ...campaign,
    isOwner,
    isMember,
    membership: membership[0] ?? null,
    myApplication: myApplication[0] ?? null,
    chapters,
  };
}

export async function getRecommendedCampaigns(userId: number) {
  const rows = await query<RowDataPacket[]>(
    `SELECT c.id, c.title, c.description, c.difficulty, c.max_players, c.status, c.recruitment_open,
            s.name AS system_name, g.name AS genre_name,
            p.display_name AS owner_display_name,
            GREATEST(0, CAST(c.max_players AS SIGNED) - (SELECT COUNT(*) FROM campaign_members cm WHERE cm.campaign_id = c.id AND cm.status = 'active')) AS open_slots
     FROM campaigns c
     JOIN rpg_systems s ON s.id = c.system_id
     JOIN genres g ON g.id = c.genre_id
     JOIN profiles p ON p.user_id = c.owner_id
     WHERE c.deleted_at IS NULL AND c.visibility = 'public' AND c.status = 'recruiting' AND c.recruitment_open = 1
       AND c.owner_id <> ?
       AND (
         c.system_id IN (SELECT system_id FROM user_systems WHERE user_id = ?)
         OR c.genre_id IN (SELECT genre_id FROM user_genres WHERE user_id = ?)
       )
     ORDER BY c.published_at DESC
     LIMIT 12`,
    [userId, userId, userId]
  );
  return rows;
}

export async function toggleFavorite(userId: number, campaignId: number, add: boolean) {
  const rows = await query<RowDataPacket[]>(
    `SELECT id FROM campaigns WHERE id = ? AND deleted_at IS NULL`,
    [campaignId]
  );
  if (rows.length === 0) {
    throw Errors.notFound('Campaign not found.');
  }
  if (add) {
    await execute(`INSERT IGNORE INTO favorites (user_id, campaign_id) VALUES (?, ?)`, [
      userId,
      campaignId,
    ]);
  } else {
    await execute(`DELETE FROM favorites WHERE user_id = ? AND campaign_id = ?`, [
      userId,
      campaignId,
    ]);
  }
  return { campaignId, favorite: add };
}

export async function listMyFavorites(userId: number) {
  return query<RowDataPacket[]>(
    `SELECT c.id, c.title, c.description, c.difficulty, c.max_players, c.status, c.recruitment_open,
            s.name AS system_name, g.name AS genre_name, p.display_name AS owner_display_name,
            GREATEST(0, CAST(c.max_players AS SIGNED) - (SELECT COUNT(*) FROM campaign_members cm WHERE cm.campaign_id = c.id AND cm.status = 'active')) AS open_slots
     FROM favorites f
     JOIN campaigns c ON c.id = f.campaign_id
     JOIN rpg_systems s ON s.id = c.system_id
     JOIN genres g ON g.id = c.genre_id
     JOIN profiles p ON p.user_id = c.owner_id
     WHERE f.user_id = ? AND c.deleted_at IS NULL
     ORDER BY f.created_at DESC`,
    [userId]
  );
}

export async function createCampaign(
  userId: number,
  input: {
    title: string;
    description?: string | null;
    storyBackground?: string | null;
    systemId: number;
    genreId: number;
    difficulty: string;
    maxPlayers: number;
    requirements?: string | null;
    preferredExperience: string;
    visibility: string;
  }
) {
  const res = await execute(
    `INSERT INTO campaigns
     (owner_id, title, description, story_background, system_id, genre_id, difficulty, max_players, requirements, preferred_experience, visibility, status)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'draft')`,
    [
      userId,
      input.title,
      input.description ?? null,
      input.storyBackground ?? null,
      input.systemId,
      input.genreId,
      input.difficulty,
      input.maxPlayers,
      input.requirements ?? null,
      input.preferredExperience,
      input.visibility,
    ]
  );
  return getCampaignDetail(res.insertId, userId);
}

export async function updateCampaign(
  campaignId: number,
  userId: number,
  input: Record<string, unknown>
) {
  await requireCampaignOwner(campaignId, userId);

  const map: Record<string, string> = {
    title: 'title',
    description: 'description',
    storyBackground: 'story_background',
    systemId: 'system_id',
    genreId: 'genre_id',
    difficulty: 'difficulty',
    maxPlayers: 'max_players',
    requirements: 'requirements',
    preferredExperience: 'preferred_experience',
    visibility: 'visibility',
  };

  const sets: string[] = [];
  const params: unknown[] = [];
  for (const [key, col] of Object.entries(map)) {
    if (input[key] !== undefined) {
      sets.push(`${col} = ?`);
      params.push(input[key]);
    }
  }

  if (sets.length > 0) {
    params.push(campaignId);
    await execute(`UPDATE campaigns SET ${sets.join(', ')} WHERE id = ?`, params);
  }
  return getCampaignDetail(campaignId, userId);
}

export async function deleteCampaign(campaignId: number, userId: number) {
  await requireCampaignOwner(campaignId, userId);
  await execute(`UPDATE campaigns SET deleted_at = UTC_TIMESTAMP() WHERE id = ?`, [campaignId]);
}

export async function publishCampaign(campaignId: number, userId: number) {
  await requireCampaignOwner(campaignId, userId);
  await execute(
    `UPDATE campaigns
     SET status = 'recruiting',
         recruitment_open = 1,
         published_at = COALESCE(published_at, UTC_TIMESTAMP())
     WHERE id = ?`,
    [campaignId]
  );
  return getCampaignDetail(campaignId, userId);
}

export async function archiveCampaign(campaignId: number, userId: number) {
  await requireCampaignOwner(campaignId, userId);
  await execute(
    `UPDATE campaigns SET status = 'archived', recruitment_open = 0 WHERE id = ?`,
    [campaignId]
  );
  return getCampaignDetail(campaignId, userId);
}

export async function changeCampaignStatus(campaignId: number, userId: number, status: string) {
  await requireCampaignOwner(campaignId, userId);
  const completedClause = status === 'completed' ? ', completed_at = UTC_TIMESTAMP()' : '';
  const recruitClause =
    status === 'recruiting'
      ? ', recruitment_open = 1, published_at = COALESCE(published_at, UTC_TIMESTAMP())'
      : status === 'archived' || status === 'completed'
      ? ', recruitment_open = 0'
      : '';
  await execute(
    `UPDATE campaigns SET status = ? ${completedClause} ${recruitClause} WHERE id = ?`,
    [status, campaignId]
  );
  return getCampaignDetail(campaignId, userId);
}

export async function setRecruitmentOpen(
  campaignId: number,
  userId: number,
  recruitmentOpen: boolean
) {
  await requireCampaignOwner(campaignId, userId);
  await execute(`UPDATE campaigns SET recruitment_open = ? WHERE id = ?`, [
    recruitmentOpen ? 1 : 0,
    campaignId,
  ]);
  return getCampaignDetail(campaignId, userId);
}

export async function updateCampaignCover(campaignId: number, userId: number, coverUrl: string) {
  await requireCampaignOwner(campaignId, userId);
  await execute(`UPDATE campaigns SET cover_url = ? WHERE id = ?`, [coverUrl, campaignId]);
  return getCampaignDetail(campaignId, userId);
}

export async function listMyCampaigns(
  userId: number,
  role?: string,
  status?: string
): Promise<RowDataPacket[]> {
  const params: unknown[] = [];
  const statusCond = status ? 'AND c.status = ?' : '';

  if (role === 'owner') {
    params.push(userId);
    if (status) params.push(status);
    return query<RowDataPacket[]>(
      `SELECT c.*, s.name AS system_name, g.name AS genre_name,
              'owner' AS my_role,
              (SELECT COUNT(*) FROM campaign_members cm WHERE cm.campaign_id = c.id AND cm.status = 'active') AS member_count
       FROM campaigns c
       JOIN rpg_systems s ON s.id = c.system_id
       JOIN genres g ON g.id = c.genre_id
       WHERE c.owner_id = ? AND c.deleted_at IS NULL ${statusCond}
       ORDER BY c.updated_at DESC`,
      params
    );
  }

  if (role === 'member') {
    params.push(userId);
    if (status) params.push(status);
    return query<RowDataPacket[]>(
      `SELECT c.*, s.name AS system_name, g.name AS genre_name,
              cm.role AS my_role, cm.character_id,
              p.display_name AS owner_display_name,
              (SELECT COUNT(*) FROM campaign_members cm2 WHERE cm2.campaign_id = c.id AND cm2.status = 'active') AS member_count
       FROM campaign_members cm
       JOIN campaigns c ON c.id = cm.campaign_id
       JOIN rpg_systems s ON s.id = c.system_id
       JOIN genres g ON g.id = c.genre_id
       JOIN profiles p ON p.user_id = c.owner_id
       WHERE cm.user_id = ? AND cm.status = 'active' AND c.deleted_at IS NULL ${statusCond}
       ORDER BY cm.joined_at DESC`,
      params
    );
  }

  // Both owned and joined
  const owned = await listMyCampaigns(userId, 'owner', status);
  const member = await listMyCampaigns(userId, 'member', status);
  return [...owned, ...member];
}

export async function listChapters(campaignId: number, userId: number) {
  await requireCampaignMemberOrOwner(campaignId, userId);
  return query<RowDataPacket[]>(
    `SELECT id, campaign_id, title, summary, position, status FROM chapters WHERE campaign_id = ? ORDER BY position ASC`,
    [campaignId]
  );
}

export async function createChapter(
  campaignId: number,
  userId: number,
  input: { title: string; summary?: string | null; status: string }
) {
  await requireCampaignOwner(campaignId, userId);
  const [[maxRow]] = [
    await query<RowDataPacket[]>(
      `SELECT COALESCE(MAX(position), 0) AS max_pos FROM chapters WHERE campaign_id = ?`,
      [campaignId]
    ),
  ];
  const position = Number(maxRow.max_pos) + 1;
  const res = await execute(
    `INSERT INTO chapters (campaign_id, title, summary, position, status) VALUES (?, ?, ?, ?, ?)`,
    [campaignId, input.title, input.summary ?? null, position, input.status]
  );
  const rows = await query<RowDataPacket[]>(`SELECT * FROM chapters WHERE id = ?`, [res.insertId]);
  return rows[0];
}

export async function updateChapter(
  campaignId: number,
  chapterId: number,
  userId: number,
  input: { title?: string; summary?: string | null; status?: string }
) {
  await requireCampaignOwner(campaignId, userId);
  const sets: string[] = [];
  const params: unknown[] = [];
  if (input.title !== undefined) {
    sets.push('title = ?');
    params.push(input.title);
  }
  if (input.summary !== undefined) {
    sets.push('summary = ?');
    params.push(input.summary);
  }
  if (input.status !== undefined) {
    sets.push('status = ?');
    params.push(input.status);
  }
  if (sets.length > 0) {
    params.push(chapterId, campaignId);
    const res = await execute(
      `UPDATE chapters SET ${sets.join(', ')} WHERE id = ? AND campaign_id = ?`,
      params
    );
    if (res.affectedRows === 0) throw Errors.notFound('Chapter not found.');
  }
  const rows = await query<RowDataPacket[]>(
    `SELECT * FROM chapters WHERE id = ? AND campaign_id = ?`,
    [chapterId, campaignId]
  );
  if (rows.length === 0) throw Errors.notFound('Chapter not found.');
  return rows[0];
}

export async function deleteChapter(campaignId: number, chapterId: number, userId: number) {
  await requireCampaignOwner(campaignId, userId);
  const res = await execute(`DELETE FROM chapters WHERE id = ? AND campaign_id = ?`, [
    chapterId,
    campaignId,
  ]);
  if (res.affectedRows === 0) throw Errors.notFound('Chapter not found.');
}

export async function reorderChapters(campaignId: number, userId: number, chapterIds: number[]) {
  await requireCampaignOwner(campaignId, userId);
  await withTransaction(async (conn) => {
    // Shift positions temporarily to avoid unique constraint collision on (campaign_id, position)
    await conn.execute(`UPDATE chapters SET position = position + 10000 WHERE campaign_id = ?`, [
      campaignId,
    ]);
    for (let i = 0; i < chapterIds.length; i++) {
      await conn.execute(
        `UPDATE chapters SET position = ? WHERE id = ? AND campaign_id = ?`,
        [i + 1, chapterIds[i], campaignId]
      );
    }
  });
  return listChapters(campaignId, userId);
}

export async function listMembers(campaignId: number, userId: number) {
  await requireCampaignMemberOrOwner(campaignId, userId);
  return query<RowDataPacket[]>(
    `SELECT cm.id, cm.campaign_id, cm.user_id, cm.role, cm.character_id, cm.status, cm.joined_at,
            u.username, p.display_name, p.avatar_url,
            ch.name AS character_name, ch.class_role AS character_class
     FROM campaign_members cm
     JOIN users u ON u.id = cm.user_id
     JOIN profiles p ON p.user_id = u.id
     LEFT JOIN characters ch ON ch.id = cm.character_id
     WHERE cm.campaign_id = ? AND cm.status = 'active'
     ORDER BY cm.joined_at ASC`,
    [campaignId]
  );
}

export async function removeMember(campaignId: number, targetUserId: number, userId: number) {
  await requireCampaignOwner(campaignId, userId);
  const res = await execute(
    `UPDATE campaign_members SET status = 'removed', left_at = UTC_TIMESTAMP()
     WHERE campaign_id = ? AND user_id = ? AND status = 'active'`,
    [campaignId, targetUserId]
  );
  if (res.affectedRows === 0) throw Errors.notFound('Member not found.');
}

export async function leaveCampaign(campaignId: number, userId: number) {
  const access = await requireCampaignMemberOrOwner(campaignId, userId);
  if (access.isOwner) {
    throw Errors.conflict('OWNER_CANNOT_LEAVE', 'Campaign owners cannot leave their own campaign.');
  }
  await execute(
    `UPDATE campaign_members SET status = 'left', left_at = UTC_TIMESTAMP()
     WHERE campaign_id = ? AND user_id = ? AND status = 'active'`,
    [campaignId, userId]
  );
}

export async function updateMember(
  campaignId: number,
  targetUserId: number,
  userId: number,
  input: { role?: string; characterId?: number | null }
) {
  await requireCampaignOwner(campaignId, userId);
  const sets: string[] = [];
  const params: unknown[] = [];
  if (input.role !== undefined) {
    sets.push('role = ?');
    params.push(input.role);
  }
  if (input.characterId !== undefined) {
    sets.push('character_id = ?');
    params.push(input.characterId);
  }
  if (sets.length > 0) {
    params.push(campaignId, targetUserId);
    const res = await execute(
      `UPDATE campaign_members SET ${sets.join(', ')} WHERE campaign_id = ? AND user_id = ? AND status = 'active'`,
      params
    );
    if (res.affectedRows === 0) throw Errors.notFound('Member not found.');
  }
  return listMembers(campaignId, userId);
}

export async function getCampaignProgress(campaignId: number, userId: number) {
  await requireCampaignOwner(campaignId, userId);
  const chapters = await query<RowDataPacket[]>(
    `SELECT * FROM chapters WHERE campaign_id = ? ORDER BY position ASC`,
    [campaignId]
  );
  const quests = await query<RowDataPacket[]>(
    `SELECT id, chapter_id, title, status, category, difficulty, published_at, closed_at
     FROM quests WHERE campaign_id = ? ORDER BY created_at ASC`,
    [campaignId]
  );
  const events = await query<RowDataPacket[]>(
    `SELECT id, scene_id, quest_id, session_id, title, description, is_public, occurred_at, created_at
     FROM story_events WHERE campaign_id = ? ORDER BY COALESCE(occurred_at, created_at) ASC`,
    [campaignId]
  );
  return { chapters, quests, timeline: events };
}
