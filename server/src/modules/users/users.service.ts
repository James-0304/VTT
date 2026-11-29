import { RowDataPacket } from 'mysql2/promise';
import { execute, query, withTransaction } from '../../config/db';
import { Errors } from '../../lib/errors';

export async function listSystems() {
  return query<RowDataPacket[]>('SELECT id, name, slug FROM rpg_systems ORDER BY id ASC');
}

export async function listGenres() {
  return query<RowDataPacket[]>('SELECT id, name, slug FROM genres ORDER BY id ASC');
}

export async function getMe(userId: number) {
  const users = await query<RowDataPacket[]>(
    `SELECT u.id, u.email, u.username, u.platform_role, u.status, u.time_zone, u.created_at,
            p.display_name, p.avatar_url, p.bio, p.experience, p.playstyle,
            p.gm_experience_notes, p.visibility, p.notify_email, p.notify_in_app
     FROM users u
     JOIN profiles p ON p.user_id = u.id
     WHERE u.id = ? AND u.deleted_at IS NULL`,
    [userId]
  );

  if (users.length === 0) {
    throw Errors.notFound('User not found.');
  }

  const systems = await query<RowDataPacket[]>(
    `SELECT s.id, s.name, s.slug
     FROM user_systems us
     JOIN rpg_systems s ON s.id = us.system_id
     WHERE us.user_id = ?`,
    [userId]
  );

  const genres = await query<RowDataPacket[]>(
    `SELECT g.id, g.name, g.slug
     FROM user_genres ug
     JOIN genres g ON g.id = ug.genre_id
     WHERE ug.user_id = ?`,
    [userId]
  );

  const availability = await query<RowDataPacket[]>(
    `SELECT id, weekday, start_time, end_time
     FROM user_availability
     WHERE user_id = ?
     ORDER BY weekday ASC, start_time ASC`,
    [userId]
  );

  return {
    ...users[0],
    preferredSystems: systems,
    preferredGenres: genres,
    availability,
  };
}

export async function updateAccount(
  userId: number,
  input: {
    email?: string;
    timeZone?: string;
    notifyEmail?: boolean;
    notifyInApp?: boolean;
  }
) {
  await withTransaction(async (conn) => {
    if (input.email !== undefined || input.timeZone !== undefined) {
      const sets: string[] = [];
      const params: any[] = [];
      if (input.email !== undefined) {
        sets.push('email = ?');
        params.push(input.email.toLowerCase());
      }
      if (input.timeZone !== undefined) {
        sets.push('time_zone = ?');
        params.push(input.timeZone);
      }
      params.push(userId);
      await conn.execute(`UPDATE users SET ${sets.join(', ')} WHERE id = ?`, params);
    }

    if (input.notifyEmail !== undefined || input.notifyInApp !== undefined) {
      const sets: string[] = [];
      const params: any[] = [];
      if (input.notifyEmail !== undefined) {
        sets.push('notify_email = ?');
        params.push(input.notifyEmail ? 1 : 0);
      }
      if (input.notifyInApp !== undefined) {
        sets.push('notify_in_app = ?');
        params.push(input.notifyInApp ? 1 : 0);
      }
      params.push(userId);
      await conn.execute(`UPDATE profiles SET ${sets.join(', ')} WHERE user_id = ?`, params);
    }
  });

  return getMe(userId);
}

export async function updateProfile(
  userId: number,
  input: {
    displayName?: string;
    bio?: string | null;
    experience?: 'newcomer' | 'casual' | 'experienced' | 'veteran';
    playstyle?: string | null;
    gmExperienceNotes?: string | null;
    visibility?: 'public' | 'members' | 'private';
  }
) {
  const sets: string[] = [];
  const params: unknown[] = [];

  if (input.displayName !== undefined) {
    sets.push('display_name = ?');
    params.push(input.displayName);
  }
  if (input.bio !== undefined) {
    sets.push('bio = ?');
    params.push(input.bio);
  }
  if (input.experience !== undefined) {
    sets.push('experience = ?');
    params.push(input.experience);
  }
  if (input.playstyle !== undefined) {
    sets.push('playstyle = ?');
    params.push(input.playstyle);
  }
  if (input.gmExperienceNotes !== undefined) {
    sets.push('gm_experience_notes = ?');
    params.push(input.gmExperienceNotes);
  }
  if (input.visibility !== undefined) {
    sets.push('visibility = ?');
    params.push(input.visibility);
  }

  if (sets.length > 0) {
    params.push(userId);
    await execute(`UPDATE profiles SET ${sets.join(', ')} WHERE user_id = ?`, params);
  }

  return getMe(userId);
}

export async function replacePreferences(
  userId: number,
  input: {
    systemIds: number[];
    genreIds: number[];
    availability: Array<{ weekday: number; startTime: string; endTime: string }>;
  }
) {
  await withTransaction(async (conn) => {
    await conn.execute(`DELETE FROM user_systems WHERE user_id = ?`, [userId]);
    for (const sid of input.systemIds) {
      await conn.execute(`INSERT IGNORE INTO user_systems (user_id, system_id) VALUES (?, ?)`, [
        userId,
        sid,
      ]);
    }

    await conn.execute(`DELETE FROM user_genres WHERE user_id = ?`, [userId]);
    for (const gid of input.genreIds) {
      await conn.execute(`INSERT IGNORE INTO user_genres (user_id, genre_id) VALUES (?, ?)`, [
        userId,
        gid,
      ]);
    }

    await conn.execute(`DELETE FROM user_availability WHERE user_id = ?`, [userId]);
    for (const slot of input.availability) {
      await conn.execute(
        `INSERT INTO user_availability (user_id, weekday, start_time, end_time) VALUES (?, ?, ?, ?)`,
        [userId, slot.weekday, slot.startTime, slot.endTime]
      );
    }
  });

  return getMe(userId);
}

export async function updateAvatar(userId: number, avatarUrl: string) {
  await execute(`UPDATE profiles SET avatar_url = ? WHERE user_id = ?`, [avatarUrl, userId]);
  return getMe(userId);
}

export async function deleteAccount(userId: number) {
  await withTransaction(async (conn) => {
    await conn.execute(
      `UPDATE users
       SET status = 'deleted',
           deleted_at = UTC_TIMESTAMP(),
           email = CONCAT('deleted_', id, '_', email),
           username = CONCAT('deleted_', id)
       WHERE id = ?`,
      [userId]
    );
    await conn.execute(
      `UPDATE refresh_tokens SET revoked_at = UTC_TIMESTAMP() WHERE user_id = ? AND revoked_at IS NULL`,
      [userId]
    );
  });
}

export async function getPublicProfile(targetUserId: number, viewerId: number) {
  const rows = await query<RowDataPacket[]>(
    `SELECT u.id, u.username, u.time_zone, u.created_at,
            p.display_name, p.avatar_url, p.bio, p.experience, p.playstyle,
            p.gm_experience_notes, p.visibility
     FROM users u
     JOIN profiles p ON p.user_id = u.id
     WHERE u.id = ? AND u.deleted_at IS NULL AND u.status = 'active'`,
    [targetUserId]
  );

  if (rows.length === 0) {
    throw Errors.notFound('User not found.');
  }

  const profile = rows[0];
  if (profile.visibility === 'private' && targetUserId !== viewerId) {
    throw Errors.notFound('Profile is private.');
  }

  if (profile.visibility === 'members' && targetUserId !== viewerId) {
    const shared = await query<RowDataPacket[]>(
      `SELECT 1 FROM campaign_members m1
       JOIN campaign_members m2 ON m1.campaign_id = m2.campaign_id
       WHERE m1.user_id = ? AND m2.user_id = ? AND m1.status = 'active' AND m2.status = 'active'
       LIMIT 1`,
      [targetUserId, viewerId]
    );
    if (shared.length === 0) {
      throw Errors.notFound('Profile is visible to campaign members only.');
    }
  }

  const campaignsHosted = await query<RowDataPacket[]>(
    `SELECT c.id, c.title, c.status, s.name AS system_name, g.name AS genre_name
     FROM campaigns c
     JOIN rpg_systems s ON s.id = c.system_id
     JOIN genres g ON g.id = c.genre_id
     WHERE c.owner_id = ? AND c.visibility = 'public' AND c.deleted_at IS NULL AND c.status <> 'draft'
     ORDER BY c.created_at DESC
     LIMIT 10`,
    [targetUserId]
  );

  return {
    ...profile,
    campaignsHosted,
  };
}
