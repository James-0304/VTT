import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import { env } from '../../config/env';
import { execute, query, withTransaction } from '../../config/db';
import { Errors } from '../../lib/errors';
import { sendMail } from '../../lib/mailer';

const BCRYPT_ROUNDS = 12;

function sha256(value: string): string {
  return crypto.createHash('sha256').update(value).digest('hex');
}

function signAccessToken(user: {
  id: number;
  email: string;
  username: string;
  platform_role: 'user' | 'admin';
  time_zone: string;
}): string {
  return jwt.sign(
    {
      sub: String(user.id),
      email: user.email,
      username: user.username,
      platformRole: user.platform_role,
      timeZone: user.time_zone || 'UTC',
    },
    env.jwt.accessSecret,
    { expiresIn: env.jwt.accessTtl as jwt.SignOptions['expiresIn'] }
  );
}

async function issueRefreshToken(userId: number): Promise<string> {
  const raw = crypto.randomBytes(48).toString('hex');
  const hash = sha256(raw);
  const expiresAt = new Date(Date.now() + env.jwt.refreshDays * 24 * 3600 * 1000);
  await execute(
    `INSERT INTO refresh_tokens (user_id, token_hash, expires_at) VALUES (?, ?, ?)`,
    [userId, hash, expiresAt]
  );
  return raw;
}

export async function registerUser(input: {
  email: string;
  username: string;
  password: string;
  displayName?: string;
  timeZone?: string;
}) {
  const emailLower = input.email.toLowerCase();
  const existing = await query<RowDataPacket[]>(
    `SELECT id, email, username FROM users WHERE email = ? OR username = ?`,
    [emailLower, input.username]
  );

  for (const row of existing) {
    if (String(row.email).toLowerCase() === emailLower) {
      throw Errors.conflict('EMAIL_TAKEN', 'That email address is already registered.', {
        email: 'Email is already in use.',
      });
    }
    if (String(row.username).toLowerCase() === input.username.toLowerCase()) {
      throw Errors.conflict('USERNAME_TAKEN', 'That username is already taken.', {
        username: 'Username is already in use.',
      });
    }
  }

  const passwordHash = await bcrypt.hash(input.password, BCRYPT_ROUNDS);
  const displayName = input.displayName || input.username;
  const timeZone = input.timeZone || 'UTC';

  const userId = await withTransaction(async (conn) => {
    const [res] = await conn.execute<ResultSetHeader>(
      `INSERT INTO users (email, username, password_hash, time_zone) VALUES (?, ?, ?, ?)`,
      [emailLower, input.username, passwordHash, timeZone]
    );
    const id = res.insertId;
    await conn.execute(
      `INSERT INTO profiles (user_id, display_name) VALUES (?, ?)`,
      [id, displayName]
    );
    return id;
  });

  const user = {
    id: userId,
    email: emailLower,
    username: input.username,
    platform_role: 'user' as const,
    time_zone: timeZone,
  };

  const accessToken = signAccessToken(user);
  const refreshToken = await issueRefreshToken(userId);

  return {
    user: {
      id: userId,
      email: emailLower,
      username: input.username,
      displayName,
      platformRole: 'user',
      timeZone,
    },
    accessToken,
    refreshToken,
  };
}

export async function loginUser(identifier: string, password: string) {
  const normalized = identifier.trim();
  const rows = await query<RowDataPacket[]>(
    `SELECT u.id, u.email, u.username, u.password_hash, u.platform_role, u.status, u.time_zone,
            p.display_name, p.avatar_url
     FROM users u
     LEFT JOIN profiles p ON p.user_id = u.id
     WHERE (u.email = ? OR u.username = ?) AND u.deleted_at IS NULL
     LIMIT 1`,
    [normalized.toLowerCase(), normalized]
  );

  if (rows.length === 0) {
    throw Errors.unauthenticated('Invalid email/username or password.');
  }

  const row = rows[0];
  if (row.status !== 'active') {
    throw Errors.forbidden('ACCOUNT_INACTIVE', 'This account is suspended or deleted.');
  }

  const valid = await bcrypt.compare(password, String(row.password_hash));
  if (!valid) {
    throw Errors.unauthenticated('Invalid email/username or password.');
  }

  const user = {
    id: Number(row.id),
    email: String(row.email),
    username: String(row.username),
    platform_role: row.platform_role as 'user' | 'admin',
    time_zone: String(row.time_zone || 'UTC'),
  };

  const accessToken = signAccessToken(user);
  const refreshToken = await issueRefreshToken(user.id);

  return {
    user: {
      id: user.id,
      email: user.email,
      username: user.username,
      displayName: row.display_name || user.username,
      avatarUrl: row.avatar_url || null,
      platformRole: user.platform_role,
      timeZone: user.time_zone,
    },
    accessToken,
    refreshToken,
  };
}

export async function rotateRefreshToken(rawToken: string) {
  const hash = sha256(rawToken);
  const rows = await query<RowDataPacket[]>(
    `SELECT rt.id, rt.user_id, rt.expires_at, rt.revoked_at,
            u.email, u.username, u.platform_role, u.status, u.time_zone
     FROM refresh_tokens rt
     JOIN users u ON u.id = rt.user_id
     WHERE rt.token_hash = ? AND u.deleted_at IS NULL
     LIMIT 1`,
    [hash]
  );

  if (rows.length === 0) {
    throw Errors.unauthenticated('Invalid refresh token.');
  }

  const row = rows[0];
  if (row.revoked_at || new Date(row.expires_at).getTime() <= Date.now()) {
    throw Errors.unauthenticated('Refresh token expired or revoked.');
  }
  if (row.status !== 'active') {
    throw Errors.forbidden('ACCOUNT_INACTIVE', 'Account is not active.');
  }

  await execute(`UPDATE refresh_tokens SET revoked_at = UTC_TIMESTAMP() WHERE id = ?`, [
    row.id,
  ]);

  const user = {
    id: Number(row.user_id),
    email: String(row.email),
    username: String(row.username),
    platform_role: row.platform_role as 'user' | 'admin',
    time_zone: String(row.time_zone || 'UTC'),
  };

  const accessToken = signAccessToken(user);
  const refreshToken = await issueRefreshToken(user.id);

  return { accessToken, refreshToken };
}

export async function revokeRefreshToken(rawToken?: string, userId?: number): Promise<void> {
  if (rawToken) {
    await execute(
      `UPDATE refresh_tokens SET revoked_at = UTC_TIMESTAMP() WHERE token_hash = ? AND revoked_at IS NULL`,
      [sha256(rawToken)]
    );
  } else if (userId) {
    await execute(
      `UPDATE refresh_tokens SET revoked_at = UTC_TIMESTAMP() WHERE user_id = ? AND revoked_at IS NULL`,
      [userId]
    );
  }
}

export async function requestPasswordReset(email: string): Promise<void> {
  const rows = await query<RowDataPacket[]>(
    `SELECT id, email FROM users WHERE email = ? AND deleted_at IS NULL AND status = 'active' LIMIT 1`,
    [email.toLowerCase()]
  );
  if (rows.length === 0) {
    return; // Never reveal whether email exists
  }

  const userId = Number(rows[0].id);
  const rawToken = crypto.randomBytes(32).toString('hex');
  const hash = sha256(rawToken);
  const expiresAt = new Date(Date.now() + 30 * 60 * 1000);

  await execute(
    `INSERT INTO password_resets (user_id, token_hash, expires_at) VALUES (?, ?, ?)`,
    [userId, hash, expiresAt]
  );

  await sendMail(
    String(rows[0].email),
    'QuestBoard password reset',
    `Use this reset token within 30 minutes: ${rawToken}`
  );
}

export async function resetPassword(rawToken: string, newPassword: string): Promise<void> {
  const hash = sha256(rawToken);
  const rows = await query<RowDataPacket[]>(
    `SELECT id, user_id, expires_at, used_at FROM password_resets WHERE token_hash = ? LIMIT 1`,
    [hash]
  );

  if (rows.length === 0) {
    throw Errors.validation('Invalid or expired password reset token.', {
      token: 'Reset link is invalid.',
    });
  }

  const row = rows[0];
  if (row.used_at || new Date(row.expires_at).getTime() <= Date.now()) {
    throw Errors.validation('Password reset token has expired or already been used.', {
      token: 'Request a new password reset link.',
    });
  }

  const passwordHash = await bcrypt.hash(newPassword, BCRYPT_ROUNDS);

  await withTransaction(async (conn) => {
    await conn.execute(`UPDATE users SET password_hash = ? WHERE id = ?`, [
      passwordHash,
      row.user_id,
    ]);
    await conn.execute(`UPDATE password_resets SET used_at = UTC_TIMESTAMP() WHERE id = ?`, [
      row.id,
    ]);
    await conn.execute(
      `UPDATE refresh_tokens SET revoked_at = UTC_TIMESTAMP() WHERE user_id = ? AND revoked_at IS NULL`,
      [row.user_id]
    );
  });
}
