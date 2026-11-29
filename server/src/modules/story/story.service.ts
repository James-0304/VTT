import { RowDataPacket } from 'mysql2/promise';
import { execute, query } from '../../config/db';
import { Errors } from '../../lib/errors';
import { requireCampaignMemberOrOwner, requireCampaignOwner } from '../../lib/permissions';

export async function listScenes(campaignId: number, userId: number) {
  const access = await requireCampaignMemberOrOwner(campaignId, userId);
  const statusCond = access.isOwner ? '' : "AND status = 'published'";
  return query<RowDataPacket[]>(
    `SELECT * FROM scenes WHERE campaign_id = ? ${statusCond} ORDER BY position ASC, id ASC`,
    [campaignId]
  );
}

export async function createScene(
  campaignId: number,
  userId: number,
  input: {
    chapterId?: number | null;
    title: string;
    description?: string | null;
    locationText?: string | null;
    environmentText?: string | null;
    status?: 'draft' | 'published';
  }
) {
  await requireCampaignOwner(campaignId, userId);
  const [[maxRow]] = [
    await query<RowDataPacket[]>(
      `SELECT COALESCE(MAX(position), 0) AS max_pos FROM scenes WHERE campaign_id = ?`,
      [campaignId]
    ),
  ];
  const res = await execute(
    `INSERT INTO scenes (campaign_id, chapter_id, title, description, location_text, environment_text, status, position)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      campaignId,
      input.chapterId ?? null,
      input.title,
      input.description ?? null,
      input.locationText ?? null,
      input.environmentText ?? null,
      input.status ?? 'draft',
      Number(maxRow.max_pos) + 1,
    ]
  );
  const rows = await query<RowDataPacket[]>(`SELECT * FROM scenes WHERE id = ?`, [res.insertId]);
  return rows[0];
}

export async function updateScene(
  sceneId: number,
  userId: number,
  input: Record<string, unknown>
) {
  const rows = await query<RowDataPacket[]>(`SELECT * FROM scenes WHERE id = ?`, [sceneId]);
  if (rows.length === 0) throw Errors.notFound('Scene not found.');
  await requireCampaignOwner(Number(rows[0].campaign_id), userId);

  const map: Record<string, string> = {
    chapterId: 'chapter_id',
    title: 'title',
    description: 'description',
    locationText: 'location_text',
    environmentText: 'environment_text',
    status: 'status',
  };
  const sets: string[] = [];
  const params: unknown[] = [];
  for (const [k, col] of Object.entries(map)) {
    if (input[k] !== undefined) {
      sets.push(`${col} = ?`);
      params.push(input[k]);
    }
  }
  if (sets.length > 0) {
    params.push(sceneId);
    await execute(`UPDATE scenes SET ${sets.join(', ')} WHERE id = ?`, params);
  }
  const updated = await query<RowDataPacket[]>(`SELECT * FROM scenes WHERE id = ?`, [sceneId]);
  return updated[0];
}

export async function deleteScene(sceneId: number, userId: number) {
  const rows = await query<RowDataPacket[]>(`SELECT * FROM scenes WHERE id = ?`, [sceneId]);
  if (rows.length === 0) throw Errors.notFound('Scene not found.');
  await requireCampaignOwner(Number(rows[0].campaign_id), userId);
  await execute(`DELETE FROM scenes WHERE id = ?`, [sceneId]);
}

export async function updateSceneImage(sceneId: number, userId: number, imageUrl: string) {
  const rows = await query<RowDataPacket[]>(`SELECT * FROM scenes WHERE id = ?`, [sceneId]);
  if (rows.length === 0) throw Errors.notFound('Scene not found.');
  await requireCampaignOwner(Number(rows[0].campaign_id), userId);
  await execute(`UPDATE scenes SET image_url = ? WHERE id = ?`, [imageUrl, sceneId]);
  const updated = await query<RowDataPacket[]>(`SELECT * FROM scenes WHERE id = ?`, [sceneId]);
  return updated[0];
}

export async function publishScene(sceneId: number, userId: number) {
  const rows = await query<RowDataPacket[]>(`SELECT * FROM scenes WHERE id = ?`, [sceneId]);
  if (rows.length === 0) throw Errors.notFound('Scene not found.');
  const scene = rows[0];
  await requireCampaignOwner(Number(scene.campaign_id), userId);
  await execute(`UPDATE scenes SET status = 'published' WHERE id = ?`, [sceneId]);
  await execute(`UPDATE game_rooms SET active_scene_id = ? WHERE campaign_id = ?`, [
    sceneId,
    scene.campaign_id,
  ]);
  const updated = await query<RowDataPacket[]>(`SELECT * FROM scenes WHERE id = ?`, [sceneId]);
  return updated[0];
}

export async function listNpcs(campaignId: number, userId: number) {
  const access = await requireCampaignMemberOrOwner(campaignId, userId);
  if (access.isOwner) {
    return query<RowDataPacket[]>(`SELECT * FROM npcs WHERE campaign_id = ? ORDER BY id DESC`, [
      campaignId,
    ]);
  }
  // Players see only revealed NPCs and never GM-only background/relationships
  return query<RowDataPacket[]>(
    `SELECT id, campaign_id, name, portrait_url, summary, is_revealed
     FROM npcs WHERE campaign_id = ? AND is_revealed = 1 ORDER BY id DESC`,
    [campaignId]
  );
}

export async function createNpc(
  campaignId: number,
  userId: number,
  input: {
    name: string;
    summary?: string | null;
    background?: string | null;
    relationships?: string | null;
    isRevealed?: boolean;
  }
) {
  await requireCampaignOwner(campaignId, userId);
  const res = await execute(
    `INSERT INTO npcs (campaign_id, name, summary, background, relationships, is_revealed)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [
      campaignId,
      input.name,
      input.summary ?? null,
      input.background ?? null,
      input.relationships ?? null,
      input.isRevealed ? 1 : 0,
    ]
  );
  const rows = await query<RowDataPacket[]>(`SELECT * FROM npcs WHERE id = ?`, [res.insertId]);
  return rows[0];
}

export async function updateNpc(npcId: number, userId: number, input: Record<string, unknown>) {
  const rows = await query<RowDataPacket[]>(`SELECT * FROM npcs WHERE id = ?`, [npcId]);
  if (rows.length === 0) throw Errors.notFound('NPC not found.');
  await requireCampaignOwner(Number(rows[0].campaign_id), userId);
  const map: Record<string, string> = {
    name: 'name',
    summary: 'summary',
    background: 'background',
    relationships: 'relationships',
  };
  const sets: string[] = [];
  const params: unknown[] = [];
  for (const [k, col] of Object.entries(map)) {
    if (input[k] !== undefined) {
      sets.push(`${col} = ?`);
      params.push(input[k]);
    }
  }
  if (input.isRevealed !== undefined) {
    sets.push('is_revealed = ?');
    params.push(input.isRevealed ? 1 : 0);
  }
  if (sets.length > 0) {
    params.push(npcId);
    await execute(`UPDATE npcs SET ${sets.join(', ')} WHERE id = ?`, params);
  }
  const updated = await query<RowDataPacket[]>(`SELECT * FROM npcs WHERE id = ?`, [npcId]);
  return updated[0];
}

export async function deleteNpc(npcId: number, userId: number) {
  const rows = await query<RowDataPacket[]>(`SELECT * FROM npcs WHERE id = ?`, [npcId]);
  if (rows.length === 0) throw Errors.notFound('NPC not found.');
  await requireCampaignOwner(Number(rows[0].campaign_id), userId);
  await execute(`DELETE FROM npcs WHERE id = ?`, [npcId]);
}

export async function listEvents(campaignId: number, userId: number) {
  const access = await requireCampaignMemberOrOwner(campaignId, userId);
  const cond = access.isOwner ? '' : 'AND is_public = 1';
  return query<RowDataPacket[]>(
    `SELECT * FROM story_events WHERE campaign_id = ? ${cond} ORDER BY COALESCE(occurred_at, created_at) DESC`,
    [campaignId]
  );
}

export async function createEvent(
  campaignId: number,
  userId: number,
  input: {
    sceneId?: number | null;
    questId?: number | null;
    sessionId?: number | null;
    title: string;
    description?: string | null;
    isPublic?: boolean;
    occurredAt?: string | null;
  }
) {
  await requireCampaignOwner(campaignId, userId);
  const res = await execute(
    `INSERT INTO story_events (campaign_id, scene_id, quest_id, session_id, title, description, is_public, occurred_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      campaignId,
      input.sceneId ?? null,
      input.questId ?? null,
      input.sessionId ?? null,
      input.title,
      input.description ?? null,
      input.isPublic === false ? 0 : 1,
      input.occurredAt ? new Date(input.occurredAt) : null,
    ]
  );
  const rows = await query<RowDataPacket[]>(`SELECT * FROM story_events WHERE id = ?`, [
    res.insertId,
  ]);
  return rows[0];
}

export async function updateEvent(eventId: number, userId: number, input: Record<string, unknown>) {
  const rows = await query<RowDataPacket[]>(`SELECT * FROM story_events WHERE id = ?`, [eventId]);
  if (rows.length === 0) throw Errors.notFound('Story event not found.');
  await requireCampaignOwner(Number(rows[0].campaign_id), userId);

  const map: Record<string, string> = {
    sceneId: 'scene_id',
    questId: 'quest_id',
    sessionId: 'session_id',
    title: 'title',
    description: 'description',
  };
  const sets: string[] = [];
  const params: unknown[] = [];
  for (const [k, col] of Object.entries(map)) {
    if (input[k] !== undefined) {
      sets.push(`${col} = ?`);
      params.push(input[k]);
    }
  }
  if (input.isPublic !== undefined) {
    sets.push('is_public = ?');
    params.push(input.isPublic ? 1 : 0);
  }
  if (sets.length > 0) {
    params.push(eventId);
    await execute(`UPDATE story_events SET ${sets.join(', ')} WHERE id = ?`, params);
  }
  const updated = await query<RowDataPacket[]>(`SELECT * FROM story_events WHERE id = ?`, [
    eventId,
  ]);
  return updated[0];
}

export async function listGmNotes(campaignId: number, userId: number) {
  await requireCampaignOwner(campaignId, userId);
  return query<RowDataPacket[]>(
    `SELECT * FROM gm_notes WHERE campaign_id = ? ORDER BY updated_at DESC`,
    [campaignId]
  );
}

export async function createGmNote(
  campaignId: number,
  userId: number,
  input: { title?: string | null; body: string }
) {
  await requireCampaignOwner(campaignId, userId);
  const res = await execute(
    `INSERT INTO gm_notes (campaign_id, author_id, title, body) VALUES (?, ?, ?, ?)`,
    [campaignId, userId, input.title ?? null, input.body]
  );
  const rows = await query<RowDataPacket[]>(`SELECT * FROM gm_notes WHERE id = ?`, [res.insertId]);
  return rows[0];
}

export async function updateGmNote(
  noteId: number,
  userId: number,
  input: { title?: string | null; body?: string }
) {
  const rows = await query<RowDataPacket[]>(`SELECT * FROM gm_notes WHERE id = ?`, [noteId]);
  if (rows.length === 0) throw Errors.notFound('Note not found.');
  await requireCampaignOwner(Number(rows[0].campaign_id), userId);

  const sets: string[] = [];
  const params: unknown[] = [];
  if (input.title !== undefined) {
    sets.push('title = ?');
    params.push(input.title);
  }
  if (input.body !== undefined) {
    sets.push('body = ?');
    params.push(input.body);
  }
  if (sets.length > 0) {
    params.push(noteId);
    await execute(`UPDATE gm_notes SET ${sets.join(', ')} WHERE id = ?`, params);
  }
  const updated = await query<RowDataPacket[]>(`SELECT * FROM gm_notes WHERE id = ?`, [noteId]);
  return updated[0];
}

export async function deleteGmNote(noteId: number, userId: number) {
  const rows = await query<RowDataPacket[]>(`SELECT * FROM gm_notes WHERE id = ?`, [noteId]);
  if (rows.length === 0) throw Errors.notFound('Note not found.');
  await requireCampaignOwner(Number(rows[0].campaign_id), userId);
  await execute(`DELETE FROM gm_notes WHERE id = ?`, [noteId]);
}
