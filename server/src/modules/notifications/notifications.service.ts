import { Server as SocketIOServer } from 'socket.io';
import { DbClient, DbRow, execute, query } from '../../config/db';

let ioRef: SocketIOServer | null = null;

export function setNotificationIo(io: SocketIOServer): void {
  ioRef = io;
}

export interface CreateNotificationInput {
  userId: number;
  type: string;
  title: string;
  body?: string | null;
  linkPath?: string | null;
}

export async function createNotification(
  input: CreateNotificationInput,
  conn?: DbClient
): Promise<number> {
  const sql = `INSERT INTO notifications (user_id, type, title, body, link_path)
               VALUES (?, ?, ?, ?, ?) RETURNING id`;
  const params = [
    input.userId,
    input.type,
    input.title,
    input.body ?? null,
    input.linkPath ?? null,
  ];

  const runner = conn ?? { execute };
  const res = await runner.execute(sql, params);
  const id = res.insertId;

  if (ioRef) {
    ioRef.to(`user:${input.userId}`).emit('notification:new', {
      id,
      type: input.type,
      title: input.title,
      body: input.body ?? null,
      linkPath: input.linkPath ?? null,
      createdAt: new Date().toISOString(),
    });
  }

  return id;
}

export async function listUserNotifications(
  userId: number,
  unreadOnly: boolean,
  limit = 50,
  offset = 0
): Promise<{ items: DbRow[]; total: number; unreadCount: number }> {
  const where = unreadOnly ? 'WHERE user_id = ? AND read_at IS NULL' : 'WHERE user_id = ?';
  const items = await query<DbRow[]>(
    `SELECT id, user_id, type, title, body, link_path, read_at, created_at
     FROM notifications
     ${where}
     ORDER BY created_at DESC, id DESC
     LIMIT ? OFFSET ?`,
    [userId, limit, offset]
  );

  const [countRow] = await query<DbRow[]>(
    `SELECT COUNT(*) AS total FROM notifications ${where}`,
    [userId]
  );

  const [unreadRow] = await query<DbRow[]>(
    `SELECT COUNT(*) AS unread_count FROM notifications WHERE user_id = ? AND read_at IS NULL`,
    [userId]
  );

  return {
    items,
    total: Number(countRow.total),
    unreadCount: Number(unreadRow.unread_count),
  };
}

export async function markNotificationRead(userId: number, id: number): Promise<boolean> {
  const res = await execute(
    `UPDATE notifications SET read_at = COALESCE(read_at, NOW()) WHERE id = ? AND user_id = ?`,
    [id, userId]
  );
  return res.affectedRows > 0;
}

export async function markAllNotificationsRead(userId: number): Promise<number> {
  const res = await execute(
    `UPDATE notifications SET read_at = NOW() WHERE user_id = ? AND read_at IS NULL`,
    [userId]
  );
  return res.affectedRows;
}
