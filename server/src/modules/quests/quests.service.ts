import { RowDataPacket } from 'mysql2/promise';
import { execute, query, withTransaction } from '../../config/db';
import { Errors } from '../../lib/errors';
import { requireCampaignMemberOrOwner, requireCampaignOwner } from '../../lib/permissions';
import { createNotification } from '../notifications/notifications.service';
import { calculateLevelFromXp } from '../characters/characters.service';

export const ALLOWED_QUEST_TRANSITIONS: Record<string, string[]> = {
  draft: ['available', 'active'],
  available: ['active', 'completed', 'failed', 'expired'],
  active: ['completed', 'failed', 'expired', 'available'],
  completed: [],
  failed: ['available', 'active'],
  expired: ['available'],
};

async function hydrateQuests(questRows: RowDataPacket[], memberId: number | null) {
  if (questRows.length === 0) return [];
  const ids = questRows.map((q) => Number(q.id));
  const placeholders = ids.map(() => '?').join(',');

  const objectives = await query<RowDataPacket[]>(
    `SELECT * FROM quest_objectives WHERE quest_id IN (${placeholders}) ORDER BY position ASC`,
    ids
  );
  const rewards = await query<RowDataPacket[]>(
    `SELECT * FROM quest_rewards WHERE quest_id IN (${placeholders}) ORDER BY id ASC`,
    ids
  );
  const assignments = await query<RowDataPacket[]>(
    `SELECT qa.*, cm.user_id, u.username, p.display_name, p.avatar_url
     FROM quest_assignments qa
     JOIN campaign_members cm ON cm.id = qa.member_id
     JOIN users u ON u.id = cm.user_id
     JOIN profiles p ON p.user_id = u.id
     WHERE qa.quest_id IN (${placeholders})`,
    ids
  );
  const progressRows = await query<RowDataPacket[]>(
    `SELECT op.*, qa.quest_id, qa.member_id
     FROM objective_progress op
     JOIN quest_assignments qa ON qa.id = op.assignment_id
     WHERE qa.quest_id IN (${placeholders}) AND op.completed_at IS NOT NULL`,
    ids
  );

  return questRows.map((q) => {
    const qid = Number(q.id);
    const qObjectives = objectives.filter((o) => Number(o.quest_id) === qid);
    const qAssignments = assignments.filter((a) => Number(a.quest_id) === qid);
    const qProgress = progressRows.filter((p) => Number(p.quest_id) === qid);

    const myAssignment = memberId
      ? qAssignments.find((a) => Number(a.member_id) === memberId)
      : null;

    const completedObjectiveIds = new Set(
      qProgress
        .filter((p) => !myAssignment || Number(p.assignment_id) === Number(myAssignment.id))
        .map((p) => Number(p.objective_id))
    );

    const enrichedObjectives: Array<Record<string, any>> = qObjectives.map((o) => ({
      ...o,
      completed: completedObjectiveIds.has(Number(o.id)),
    }));

    const requiredCount = enrichedObjectives.filter((o) => !o.is_optional).length || enrichedObjectives.length;
    const completedCount = enrichedObjectives.filter((o) => o.completed).length;
    const progressPercent =
      requiredCount > 0 ? Math.min(100, Math.round((completedCount / requiredCount) * 100)) : 0;

    return {
      ...q,
      objectives: enrichedObjectives,
      rewards: rewards.filter((r) => Number(r.quest_id) === qid),
      assignments: qAssignments,
      progressPercent,
    };
  });
}

export async function listCampaignQuests(
  campaignId: number,
  userId: number,
  status?: string
) {
  const access = await requireCampaignMemberOrOwner(campaignId, userId);

  const conditions = ['q.campaign_id = ?'];
  const params: unknown[] = [campaignId];

  if (status) {
    conditions.push('q.status = ?');
    params.push(status);
  }

  if (!access.isOwner) {
    // Players never see draft quests or hidden availability quests,
    // and assigned_only quests are visible only if assigned to this member.
    conditions.push("q.status <> 'draft'");
    conditions.push("q.availability <> 'hidden'");
    conditions.push(
      `(q.availability = 'board' OR EXISTS (
         SELECT 1 FROM quest_assignments qa WHERE qa.quest_id = q.id AND qa.member_id = ?
       ))`
    );
    params.push(access.memberId ?? 0);
  }

  const rows = await query<RowDataPacket[]>(
    `SELECT q.*, ch.title AS chapter_title
     FROM quests q
     LEFT JOIN chapters ch ON ch.id = q.chapter_id
     WHERE ${conditions.join(' AND ')}
     ORDER BY FIELD(q.status, 'active', 'available', 'draft', 'completed', 'failed', 'expired'), q.updated_at DESC`,
    params
  );

  return hydrateQuests(rows, access.memberId);
}

export async function getQuestDetail(questId: number, userId: number) {
  const rows = await query<RowDataPacket[]>(
    `SELECT q.*, ch.title AS chapter_title FROM quests q
     LEFT JOIN chapters ch ON ch.id = q.chapter_id
     WHERE q.id = ?`,
    [questId]
  );
  if (rows.length === 0) throw Errors.notFound('Quest not found.');

  const quest = rows[0];
  const access = await requireCampaignMemberOrOwner(Number(quest.campaign_id), userId);

  if (!access.isOwner) {
    if (quest.status === 'draft' || quest.availability === 'hidden') {
      throw Errors.notFound('Quest not found.');
    }
    if (quest.availability === 'assigned_only') {
      const assigned = await query<RowDataPacket[]>(
        `SELECT 1 FROM quest_assignments WHERE quest_id = ? AND member_id = ? LIMIT 1`,
        [questId, access.memberId ?? 0]
      );
      if (assigned.length === 0) throw Errors.notFound('Quest not found.');
    }
  }

  const hydrated = await hydrateQuests([quest], access.memberId);
  return hydrated[0];
}

export async function createQuest(
  campaignId: number,
  userId: number,
  input: {
    chapterId?: number | null;
    title: string;
    description?: string | null;
    storyBackground?: string | null;
    category: string;
    difficulty: string;
    requirements?: string | null;
    deadlineAt?: string | null;
    availability: string;
  }
) {
  await requireCampaignOwner(campaignId, userId);
  const res = await execute(
    `INSERT INTO quests (campaign_id, chapter_id, title, description, story_background, category, difficulty, requirements, deadline_at, availability, status)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'draft')`,
    [
      campaignId,
      input.chapterId ?? null,
      input.title,
      input.description ?? null,
      input.storyBackground ?? null,
      input.category,
      input.difficulty,
      input.requirements ?? null,
      input.deadlineAt ? new Date(input.deadlineAt) : null,
      input.availability,
    ]
  );

  await execute(
    `INSERT INTO quest_status_history (quest_id, from_status, to_status, changed_by) VALUES (?, NULL, 'draft', ?)`,
    [res.insertId, userId]
  );

  return getQuestDetail(res.insertId, userId);
}

async function requireQuestOwner(questId: number, userId: number) {
  const rows = await query<RowDataPacket[]>(`SELECT * FROM quests WHERE id = ?`, [questId]);
  if (rows.length === 0) throw Errors.notFound('Quest not found.');
  await requireCampaignOwner(Number(rows[0].campaign_id), userId);
  return rows[0];
}

export async function updateQuest(
  questId: number,
  userId: number,
  input: Record<string, unknown>
) {
  await requireQuestOwner(questId, userId);
  const map: Record<string, string> = {
    chapterId: 'chapter_id',
    title: 'title',
    description: 'description',
    storyBackground: 'story_background',
    category: 'category',
    difficulty: 'difficulty',
    requirements: 'requirements',
    availability: 'availability',
  };
  const sets: string[] = [];
  const params: unknown[] = [];
  for (const [k, col] of Object.entries(map)) {
    if (input[k] !== undefined) {
      sets.push(`${col} = ?`);
      params.push(input[k]);
    }
  }
  if (input.deadlineAt !== undefined) {
    sets.push('deadline_at = ?');
    params.push(input.deadlineAt ? new Date(String(input.deadlineAt)) : null);
  }
  if (sets.length > 0) {
    params.push(questId);
    await execute(`UPDATE quests SET ${sets.join(', ')} WHERE id = ?`, params);
  }
  return getQuestDetail(questId, userId);
}

export async function deleteQuest(questId: number, userId: number) {
  await requireQuestOwner(questId, userId);
  await execute(`DELETE FROM quests WHERE id = ?`, [questId]);
}

export async function updateQuestImage(questId: number, userId: number, imageUrl: string) {
  await requireQuestOwner(questId, userId);
  await execute(`UPDATE quests SET image_url = ? WHERE id = ?`, [imageUrl, questId]);
  return getQuestDetail(questId, userId);
}

export async function publishQuest(
  questId: number,
  userId: number,
  initialStatus: 'available' | 'active' = 'available'
) {
  const quest = await requireQuestOwner(questId, userId);

  await withTransaction(async (conn) => {
    await conn.execute(
      `UPDATE quests
       SET status = ?,
           availability = IF(availability = 'hidden', 'board', availability),
           published_at = COALESCE(published_at, UTC_TIMESTAMP())
       WHERE id = ?`,
      [initialStatus, questId]
    );
    await conn.execute(
      `INSERT INTO quest_status_history (quest_id, from_status, to_status, changed_by) VALUES (?, ?, ?, ?)`,
      [questId, quest.status, initialStatus, userId]
    );

    const [assignees] = await conn.execute<RowDataPacket[]>(
      `SELECT cm.user_id FROM quest_assignments qa
       JOIN campaign_members cm ON cm.id = qa.member_id
       WHERE qa.quest_id = ?`,
      [questId]
    );
    for (const row of assignees) {
      await createNotification(
        {
          userId: Number(row.user_id),
          type: 'quest.assigned',
          title: 'New quest posted',
          body: `${quest.title} is now ${initialStatus} on the Quest Board.`,
          linkPath: `/campaigns/${quest.campaign_id}/quests`,
        },
        conn
      );
    }
  });

  return getQuestDetail(questId, userId);
}

export async function changeQuestStatus(
  questId: number,
  userId: number,
  newStatus: 'available' | 'active' | 'completed' | 'failed'
) {
  const quest = await requireQuestOwner(questId, userId);
  const allowed = ALLOWED_QUEST_TRANSITIONS[quest.status] ?? [];
  if (!allowed.includes(newStatus)) {
    throw Errors.conflict(
      'INVALID_QUEST_TRANSITION',
      `Cannot move quest from ${quest.status} to ${newStatus}.`
    );
  }

  await withTransaction(async (conn) => {
    const isClosed = newStatus === 'completed' || newStatus === 'failed';
    await conn.execute(
      `UPDATE quests SET status = ?, closed_at = ${isClosed ? 'UTC_TIMESTAMP()' : 'NULL'} WHERE id = ?`,
      [newStatus, questId]
    );
    await conn.execute(
      `INSERT INTO quest_status_history (quest_id, from_status, to_status, changed_by) VALUES (?, ?, ?, ?)`,
      [questId, quest.status, newStatus, userId]
    );

    if (newStatus === 'completed') {
      await conn.execute(
        `UPDATE quest_assignments SET status = 'completed' WHERE quest_id = ?`,
        [questId]
      );
      const [xpRewards] = await conn.execute<RowDataPacket[]>(
        `SELECT COALESCE(SUM(amount), 0) AS total_xp FROM quest_rewards WHERE quest_id = ? AND type = 'xp'`,
        [questId]
      );
      const xpAmount = Number(xpRewards[0].total_xp || 0);
      if (xpAmount > 0) {
        const [chars] = await conn.execute<RowDataPacket[]>(
          `SELECT ch.id, ch.experience
           FROM quest_assignments qa
           JOIN campaign_members cm ON cm.id = qa.member_id
           JOIN characters ch ON ch.id = cm.character_id
           WHERE qa.quest_id = ? AND ch.deleted_at IS NULL`,
          [questId]
        );
        for (const ch of chars) {
          const updatedXp = Number(ch.experience) + xpAmount;
          await conn.execute(`UPDATE characters SET experience = ?, level = ? WHERE id = ?`, [
            updatedXp,
            calculateLevelFromXp(updatedXp),
            ch.id,
          ]);
        }
      }
    } else if (newStatus === 'failed') {
      await conn.execute(
        `UPDATE quest_assignments SET status = 'failed' WHERE quest_id = ?`,
        [questId]
      );
    }
  });

  return getQuestDetail(questId, userId);
}

export async function replaceObjectives(
  questId: number,
  userId: number,
  objectives: Array<{ description: string; isOptional?: boolean }>
) {
  await requireQuestOwner(questId, userId);
  await withTransaction(async (conn) => {
    await conn.execute(`DELETE FROM quest_objectives WHERE quest_id = ?`, [questId]);
    for (let i = 0; i < objectives.length; i++) {
      await conn.execute(
        `INSERT INTO quest_objectives (quest_id, description, position, is_optional) VALUES (?, ?, ?, ?)`,
        [questId, objectives[i].description, i + 1, objectives[i].isOptional ? 1 : 0]
      );
    }
  });
  return getQuestDetail(questId, userId);
}

export async function replaceRewards(
  questId: number,
  userId: number,
  rewards: Array<{ type: 'xp' | 'gold' | 'item' | 'text'; amount?: number | null; label?: string | null }>
) {
  await requireQuestOwner(questId, userId);
  await withTransaction(async (conn) => {
    await conn.execute(`DELETE FROM quest_rewards WHERE quest_id = ?`, [questId]);
    for (const r of rewards) {
      await conn.execute(
        `INSERT INTO quest_rewards (quest_id, type, amount, label) VALUES (?, ?, ?, ?)`,
        [questId, r.type, r.amount ?? null, r.label ?? null]
      );
    }
  });
  return getQuestDetail(questId, userId);
}

export async function assignQuest(
  questId: number,
  userId: number,
  input: { scope: 'party' | 'members'; memberIds?: number[] }
) {
  const quest = await requireQuestOwner(questId, userId);

  await withTransaction(async (conn) => {
    let targetMemberIds: number[] = [];
    if (input.scope === 'party') {
      const [members] = await conn.execute<RowDataPacket[]>(
        `SELECT id FROM campaign_members WHERE campaign_id = ? AND status = 'active'`,
        [quest.campaign_id]
      );
      targetMemberIds = members.map((m) => Number(m.id));
    } else {
      targetMemberIds = input.memberIds ?? [];
    }

    await conn.execute(`DELETE FROM quest_assignments WHERE quest_id = ?`, [questId]);
    for (const memberId of targetMemberIds) {
      await conn.execute(
        `INSERT IGNORE INTO quest_assignments (quest_id, member_id, status) VALUES (?, ?, 'assigned')`,
        [questId, memberId]
      );
    }
  });

  return getQuestDetail(questId, userId);
}

export async function markObjectiveProgress(
  questId: number,
  objectiveId: number,
  userId: number,
  input: { completed: boolean; memberId?: number }
) {
  await requireQuestOwner(questId, userId);

  const assignments = input.memberId
    ? await query<RowDataPacket[]>(
        `SELECT id FROM quest_assignments WHERE quest_id = ? AND member_id = ?`,
        [questId, input.memberId]
      )
    : await query<RowDataPacket[]>(`SELECT id FROM quest_assignments WHERE quest_id = ?`, [questId]);

  for (const a of assignments) {
    if (input.completed) {
      await execute(
        `INSERT INTO objective_progress (objective_id, assignment_id, completed_at, marked_by)
         VALUES (?, ?, UTC_TIMESTAMP(), ?)
         ON DUPLICATE KEY UPDATE completed_at = UTC_TIMESTAMP(), marked_by = VALUES(marked_by)`,
        [objectiveId, a.id, userId]
      );
    } else {
      await execute(
        `DELETE FROM objective_progress WHERE objective_id = ? AND assignment_id = ?`,
        [objectiveId, a.id]
      );
    }
  }

  return getQuestDetail(questId, userId);
}

export async function getQuestHistory(questId: number, userId: number) {
  await requireQuestOwner(questId, userId);
  return query<RowDataPacket[]>(
    `SELECT h.*, p.display_name AS changed_by_name
     FROM quest_status_history h
     LEFT JOIN profiles p ON p.user_id = h.changed_by
     WHERE h.quest_id = ?
     ORDER BY h.changed_at ASC, h.id ASC`,
    [questId]
  );
}

export async function listQuestRecords(campaignId: number, userId: number) {
  await requireCampaignMemberOrOwner(campaignId, userId);
  const rows = await query<RowDataPacket[]>(
    `SELECT * FROM quests WHERE campaign_id = ? AND status IN ('completed', 'failed', 'expired') ORDER BY closed_at DESC`,
    [campaignId]
  );
  return hydrateQuests(rows, null);
}
