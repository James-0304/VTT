import { ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import { execute, query, withTransaction } from '../../config/db';
import { Errors } from '../../lib/errors';
import { requireCampaignOwner } from '../../lib/permissions';
import { createNotification } from '../notifications/notifications.service';

export function calculateLevelFromXp(xp: number): number {
  const thresholds = [0, 300, 900, 2700, 6500, 14000, 23000, 34000, 48000, 64000];
  let level = 1;
  for (let i = 0; i < thresholds.length; i++) {
    if (xp >= thresholds[i]) {
      level = i + 1;
    }
  }
  return level;
}

export async function listMyCharacters(userId: number) {
  return query<RowDataPacket[]>(
    `SELECT ch.*, s.name AS system_name, s.slug AS system_slug
     FROM characters ch
     JOIN rpg_systems s ON s.id = ch.system_id
     WHERE ch.user_id = ? AND ch.deleted_at IS NULL
     ORDER BY ch.updated_at DESC`,
    [userId]
  );
}

export async function getCharacterDetail(
  characterId: number,
  viewerId: number
): Promise<Record<string, any>> {
  const rows = await query<RowDataPacket[]>(
    `SELECT ch.*, s.name AS system_name, s.slug AS system_slug,
            u.username AS owner_username, p.display_name AS owner_display_name
     FROM characters ch
     JOIN rpg_systems s ON s.id = ch.system_id
     JOIN users u ON u.id = ch.user_id
     JOIN profiles p ON p.user_id = u.id
     WHERE ch.id = ? AND ch.deleted_at IS NULL`,
    [characterId]
  );
  if (rows.length === 0) throw Errors.notFound('Character not found.');

  const character = rows[0];
  const isOwner = Number(character.user_id) === viewerId;

  if (!isOwner) {
    // Allow campaign GM or fellow active member in a campaign using this character
    const gmCheck = await query<RowDataPacket[]>(
      `SELECT 1
       FROM campaign_members cm
       JOIN campaigns c ON c.id = cm.campaign_id
       WHERE cm.character_id = ? AND cm.status = 'active' AND c.deleted_at IS NULL
         AND (c.owner_id = ? OR EXISTS (
           SELECT 1 FROM campaign_members cm2
           WHERE cm2.campaign_id = c.id AND cm2.user_id = ? AND cm2.status = 'active'
         ))
       LIMIT 1`,
      [characterId, viewerId, viewerId]
    );
    if (gmCheck.length === 0) {
      throw Errors.notFound('Character not found.');
    }
  }

  const attributes = await query<RowDataPacket[]>(
    `SELECT id, attr_key, attr_value FROM character_attributes WHERE character_id = ? ORDER BY id ASC`,
    [characterId]
  );
  const skills = await query<RowDataPacket[]>(
    `SELECT id, name, kind, rank_value, description FROM character_skills WHERE character_id = ? ORDER BY id ASC`,
    [characterId]
  );
  const items = await query<RowDataPacket[]>(
    `SELECT id, name, quantity, description FROM character_items WHERE character_id = ? ORDER BY id ASC`,
    [characterId]
  );
  const reviews = await query<RowDataPacket[]>(
    `SELECT cr.*, c.title AS campaign_title, p.display_name AS reviewer_name
     FROM character_reviews cr
     JOIN campaigns c ON c.id = cr.campaign_id
     JOIN profiles p ON p.user_id = cr.reviewer_id
     WHERE cr.character_id = ?
     ORDER BY cr.created_at DESC`,
    [characterId]
  );

  return {
    ...character,
    isOwner,
    attributes,
    skills,
    items,
    reviews,
  };
}

export async function createCharacter(
  userId: number,
  input: {
    systemId: number;
    name: string;
    classRole?: string | null;
    background?: string | null;
    level?: number;
    experience?: number;
    isTemplate?: boolean;
  }
) {
  const res = await execute(
    `INSERT INTO characters (user_id, system_id, name, class_role, background, level, experience, is_template)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      userId,
      input.systemId,
      input.name,
      input.classRole ?? null,
      input.background ?? null,
      input.level ?? 1,
      input.experience ?? 0,
      input.isTemplate ? 1 : 0,
    ]
  );
  return getCharacterDetail(res.insertId, userId);
}

async function assertCharacterOwner(characterId: number, userId: number) {
  const rows = await query<RowDataPacket[]>(
    `SELECT id, user_id FROM characters WHERE id = ? AND deleted_at IS NULL`,
    [characterId]
  );
  if (rows.length === 0) throw Errors.notFound('Character not found.');
  if (Number(rows[0].user_id) !== userId) {
    throw Errors.forbidden('NOT_CHARACTER_OWNER', 'Only the character owner can edit this character.');
  }
}

export async function updateCharacter(
  characterId: number,
  userId: number,
  input: Record<string, unknown>
) {
  await assertCharacterOwner(characterId, userId);
  const map: Record<string, string> = {
    systemId: 'system_id',
    name: 'name',
    classRole: 'class_role',
    background: 'background',
    level: 'level',
    experience: 'experience',
    isTemplate: 'is_template',
  };
  const sets: string[] = [];
  const params: unknown[] = [];
  for (const [k, col] of Object.entries(map)) {
    if (input[k] !== undefined) {
      sets.push(`${col} = ?`);
      params.push(k === 'isTemplate' ? (input[k] ? 1 : 0) : input[k]);
    }
  }
  if (sets.length > 0) {
    params.push(characterId);
    await execute(`UPDATE characters SET ${sets.join(', ')} WHERE id = ?`, params);
  }
  return getCharacterDetail(characterId, userId);
}

export async function deleteCharacter(characterId: number, userId: number) {
  await assertCharacterOwner(characterId, userId);
  await execute(`UPDATE characters SET deleted_at = UTC_TIMESTAMP() WHERE id = ?`, [characterId]);
}

export async function updateCharacterPortrait(
  characterId: number,
  userId: number,
  portraitUrl: string
) {
  await assertCharacterOwner(characterId, userId);
  await execute(`UPDATE characters SET portrait_url = ? WHERE id = ?`, [portraitUrl, characterId]);
  return getCharacterDetail(characterId, userId);
}

export async function duplicateCharacter(characterId: number, userId: number) {
  const source = await getCharacterDetail(characterId, userId);
  if (Number(source.user_id) !== userId && !source.is_template) {
    throw Errors.forbidden('NOT_ALLOWED', 'You can only duplicate your own character or a template.');
  }

  const newId = await withTransaction(async (conn) => {
    const [res] = await conn.execute<ResultSetHeader>(
      `INSERT INTO characters (user_id, system_id, name, portrait_url, class_role, background, level, experience, is_template)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0)`,
      [
        userId,
        source.system_id,
        `${source.name} (Copy)`,
        source.portrait_url,
        source.class_role,
        source.background,
        source.level,
        source.experience,
      ]
    );
    const id = res.insertId;
    for (const a of source.attributes) {
      await conn.execute(
        `INSERT INTO character_attributes (character_id, attr_key, attr_value) VALUES (?, ?, ?)`,
        [id, a.attr_key, a.attr_value]
      );
    }
    for (const s of source.skills) {
      await conn.execute(
        `INSERT INTO character_skills (character_id, name, kind, rank_value, description) VALUES (?, ?, ?, ?, ?)`,
        [id, s.name, s.kind, s.rank_value, s.description]
      );
    }
    for (const it of source.items) {
      await conn.execute(
        `INSERT INTO character_items (character_id, name, quantity, description) VALUES (?, ?, ?, ?)`,
        [id, it.name, it.quantity, it.description]
      );
    }
    return id;
  });

  return getCharacterDetail(newId, userId);
}

export async function replaceAttributes(
  characterId: number,
  userId: number,
  attributes: Array<{ key: string; value: number }>
) {
  await assertCharacterOwner(characterId, userId);
  await withTransaction(async (conn) => {
    await conn.execute(`DELETE FROM character_attributes WHERE character_id = ?`, [characterId]);
    for (const a of attributes) {
      await conn.execute(
        `INSERT INTO character_attributes (character_id, attr_key, attr_value) VALUES (?, ?, ?)`,
        [characterId, a.key, a.value]
      );
    }
  });
  return getCharacterDetail(characterId, userId);
}

export async function replaceSkills(
  characterId: number,
  userId: number,
  skills: Array<{
    name: string;
    kind: 'skill' | 'ability' | 'spell' | 'feature';
    rankValue?: number | null;
    description?: string | null;
  }>
) {
  await assertCharacterOwner(characterId, userId);
  await withTransaction(async (conn) => {
    await conn.execute(`DELETE FROM character_skills WHERE character_id = ?`, [characterId]);
    for (const s of skills) {
      await conn.execute(
        `INSERT INTO character_skills (character_id, name, kind, rank_value, description) VALUES (?, ?, ?, ?, ?)`,
        [characterId, s.name, s.kind, s.rankValue ?? null, s.description ?? null]
      );
    }
  });
  return getCharacterDetail(characterId, userId);
}

export async function replaceItems(
  characterId: number,
  userId: number,
  items: Array<{ name: string; quantity: number; description?: string | null }>
) {
  await assertCharacterOwner(characterId, userId);
  await withTransaction(async (conn) => {
    await conn.execute(`DELETE FROM character_items WHERE character_id = ?`, [characterId]);
    for (const item of items) {
      await conn.execute(
        `INSERT INTO character_items (character_id, name, quantity, description) VALUES (?, ?, ?, ?)`,
        [characterId, item.name, item.quantity, item.description ?? null]
      );
    }
  });
  return getCharacterDetail(characterId, userId);
}

export async function awardCharacterXp(characterId: number, gmUserId: number, amount: number) {
  const rows = await query<RowDataPacket[]>(
    `SELECT ch.id, ch.user_id, ch.experience
     FROM characters ch
     WHERE ch.id = ? AND ch.deleted_at IS NULL`,
    [characterId]
  );
  if (rows.length === 0) throw Errors.notFound('Character not found.');

  // Verify caller owns a campaign where this character is active (or owns the character)
  const charRow = rows[0];
  if (Number(charRow.user_id) !== gmUserId) {
    const gmCheck = await query<RowDataPacket[]>(
      `SELECT 1 FROM campaign_members cm
       JOIN campaigns c ON c.id = cm.campaign_id
       WHERE cm.character_id = ? AND cm.status = 'active' AND c.owner_id = ? AND c.deleted_at IS NULL
       LIMIT 1`,
      [characterId, gmUserId]
    );
    if (gmCheck.length === 0) {
      throw Errors.forbidden('NOT_CAMPAIGN_OWNER', 'Only a campaign GM can award XP.');
    }
  }

  const newXp = Math.max(0, Number(charRow.experience) + amount);
  const newLevel = calculateLevelFromXp(newXp);
  await execute(`UPDATE characters SET experience = ?, level = ? WHERE id = ?`, [
    newXp,
    newLevel,
    characterId,
  ]);
  return getCharacterDetail(characterId, gmUserId);
}

export async function listCampaignCharacters(campaignId: number, gmUserId: number) {
  await requireCampaignOwner(campaignId, gmUserId);
  return query<RowDataPacket[]>(
    `SELECT cm.id AS member_id, cm.user_id, cm.role,
            u.username, p.display_name AS player_name,
            ch.id AS character_id, ch.name, ch.class_role, ch.level, ch.experience, ch.portrait_url,
            (SELECT cr.status FROM character_reviews cr
             WHERE cr.campaign_id = cm.campaign_id AND cr.character_id = ch.id
             ORDER BY cr.created_at DESC, cr.id DESC LIMIT 1) AS review_status,
            (SELECT cr.comment FROM character_reviews cr
             WHERE cr.campaign_id = cm.campaign_id AND cr.character_id = ch.id
             ORDER BY cr.created_at DESC, cr.id DESC LIMIT 1) AS review_comment
     FROM campaign_members cm
     JOIN users u ON u.id = cm.user_id
     JOIN profiles p ON p.user_id = u.id
     LEFT JOIN characters ch ON ch.id = cm.character_id AND ch.deleted_at IS NULL
     WHERE cm.campaign_id = ? AND cm.status = 'active'`,
    [campaignId]
  );
}

export async function reviewCharacter(
  campaignId: number,
  characterId: number,
  gmUserId: number,
  input: {
    status: 'approved' | 'rejected' | 'revision_requested';
    comment?: string | null;
    restrictions?: string | null;
  }
) {
  await requireCampaignOwner(campaignId, gmUserId);
  const chars = await query<RowDataPacket[]>(
    `SELECT ch.id, ch.user_id, ch.name FROM characters ch WHERE ch.id = ? AND ch.deleted_at IS NULL`,
    [characterId]
  );
  if (chars.length === 0) throw Errors.notFound('Character not found.');

  const res = await execute(
    `INSERT INTO character_reviews (campaign_id, character_id, reviewer_id, status, comment, restrictions, reviewed_at)
     VALUES (?, ?, ?, ?, ?, ?, UTC_TIMESTAMP())`,
    [
      campaignId,
      characterId,
      gmUserId,
      input.status,
      input.comment ?? null,
      input.restrictions ?? null,
    ]
  );

  await createNotification({
    userId: Number(chars[0].user_id),
    type: 'character.reviewed',
    title: `Character ${input.status.replace('_', ' ')}`,
    body: `${chars[0].name} was marked ${input.status.replace('_', ' ')}${
      input.comment ? `: ${input.comment}` : '.'
    }`,
    linkPath: `/characters/${characterId}`,
  });

  const rows = await query<RowDataPacket[]>(`SELECT * FROM character_reviews WHERE id = ?`, [
    res.insertId,
  ]);
  return rows[0];
}
