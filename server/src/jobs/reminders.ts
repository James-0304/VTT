import cron from 'node-cron';
import { DbRow, execute, query, withTransaction } from '../config/db';
import { sendMail } from '../lib/mailer';
import { createNotification } from '../modules/notifications/notifications.service';

export async function processDueReminders(): Promise<number> {
  const emailQueue: Array<{ to: string; subject: string; text: string }> = [];

  const sentCount = await withTransaction(async (conn) => {
    const due = await conn.query(
      `SELECT r.id, r.session_id, r.kind, s.title AS session_title, s.campaign_id, s.starts_at,
              c.title AS campaign_title
       FROM reminders r
       JOIN sessions s ON s.id = r.session_id
       JOIN campaigns c ON c.id = s.campaign_id
       WHERE r.sent_at IS NULL AND r.remind_at <= NOW() AND s.status = 'scheduled'
       FOR UPDATE OF r`
    );

    if (due.length === 0) return 0;

    let count = 0;
    for (const rem of due) {
      await conn.execute(`UPDATE reminders SET sent_at = NOW() WHERE id = ?`, [rem.id]);

      const members = await conn.query(
        `SELECT u.id AS user_id, u.email, p.notify_email, p.notify_in_app, p.display_name
         FROM users u
         LEFT JOIN profiles p ON p.user_id = u.id
         WHERE u.id IN (
           SELECT user_id FROM campaign_members WHERE campaign_id = ? AND status = 'active'
           UNION
           SELECT owner_id AS user_id FROM campaigns WHERE id = ?
         )`,
        [rem.campaign_id, rem.campaign_id]
      );

      for (const m of members) {
        if (Boolean(m.notify_in_app ?? true)) {
          await createNotification(
            {
              userId: Number(m.user_id),
              type: 'session.reminder',
              title: `Session reminder (${rem.kind})`,
              body: `${rem.session_title} (${rem.campaign_title}) starts soon.`,
              linkPath: `/schedule`,
            },
            conn
          );
        }
        if (Boolean(m.notify_email ?? true) && m.email) {
          const startsAt = new Date(rem.starts_at).toUTCString();
          emailQueue.push({
            to: String(m.email),
            subject: `[QuestBoard] Reminder (${rem.kind}): ${rem.session_title}`,
            text: `Hi ${m.display_name || 'Adventurer'},\n\nYour upcoming session "${rem.session_title}" for "${rem.campaign_title}" starts at ${startsAt}.\n\nLog in to QuestBoard -> Schedule to join the Game Room when live.`,
          });
        }
      }
      count++;
    }

    return count;
  });

  for (const mail of emailQueue) {
    await sendMail(mail.to, mail.subject, mail.text).catch((err) => {
      console.error('[reminders] email send error:', err);
    });
  }

  return sentCount;
}

export async function expireOverdueQuests(): Promise<number> {
  const overdue = await query<DbRow[]>(
    `SELECT id, status FROM quests
     WHERE deadline_at IS NOT NULL AND deadline_at < NOW()
       AND status IN ('available', 'active')`
  );
  for (const q of overdue) {
    await execute(
      `UPDATE quests SET status = 'expired', closed_at = NOW() WHERE id = ?`,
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
