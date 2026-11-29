import cron from 'node-cron';
import { RowDataPacket } from 'mysql2/promise';
import { execute, query, withTransaction } from '../config/db';
import { createNotification } from '../modules/notifications/notifications.service';

export async function processDueReminders(): Promise<number> {
  return withTransaction(async (conn) => {
    const [due] = await conn.execute<RowDataPacket[]>(
      `SELECT r.id, r.session_id, r.kind, s.title AS session_title, s.campaign_id, s.starts_at
       FROM reminders r
       JOIN sessions s ON s.id = r.session_id
       WHERE r.sent_at IS NULL AND r.remind_at <= UTC_TIMESTAMP() AND s.status = 'scheduled'
       FOR UPDATE`
    );

    if (due.length === 0) return 0;

    let sentCount = 0;
    for (const rem of due) {
      await conn.execute(`UPDATE reminders SET sent_at = UTC_TIMESTAMP() WHERE id = ?`, [rem.id]);

      const [members] = await conn.execute<RowDataPacket[]>(
        `SELECT user_id FROM campaign_members WHERE campaign_id = ? AND status = 'active'
         UNION
         SELECT owner_id AS user_id FROM campaigns WHERE id = ?`,
        [rem.campaign_id, rem.campaign_id]
      );

      for (const m of members) {
        await createNotification(
          {
            userId: Number(m.user_id),
            type: 'session.reminder',
            title: `Session reminder (${rem.kind})`,
            body: `${rem.session_title} starts soon.`,
            linkPath: `/schedule`,
          },
          conn
        );
      }
      sentCount++;
    }

    return sentCount;
  });
}

export async function expireOverdueQuests(): Promise<number> {
  const overdue = await query<RowDataPacket[]>(
    `SELECT id, status FROM quests
     WHERE deadline_at IS NOT NULL AND deadline_at < UTC_TIMESTAMP()
       AND status IN ('available', 'active')`
  );
  for (const q of overdue) {
    await execute(
      `UPDATE quests SET status = 'expired', closed_at = UTC_TIMESTAMP() WHERE id = ?`,
      [q.id]
    );
    await execute(
      `INSERT INTO quest_status_history (quest_id, from_status, to_status, changed_by) VALUES (?, ?, 'expired', NULL)`,
      [q.id, q.status]
    );
  }
  return overdue.length;
}

export function startScheduledJobs(): cron.ScheduledTask {
  return cron.schedule('* * * * *', async () => {
    try {
      await processDueReminders();
      await expireOverdueQuests();
    } catch (err) {
      console.error('[scheduler] error:', err);
    }
  });
}
