import { Server as HttpServer } from 'http';
import { Server as SocketIOServer, Socket } from 'socket.io';
import { z } from 'zod';
import { env } from '../config/env';
import { DbRow, execute, query } from '../config/db';
import { verifyAccessToken, AuthUser } from '../middleware/auth';
import { evaluateDiceFormula } from '../lib/dice';
import { setNotificationIo } from '../modules/notifications/notifications.service';
import { getSessionChatHistory, getSessionRollHistory } from '../modules/sessions/sessions.service';
import bcrypt from 'bcryptjs';

interface SocketState {
  user: AuthUser;
  sessionId?: number;
  campaignId?: number;
  isOwner?: boolean;
  characterId?: number | null;
}

const roomJoinSchema = z.object({
  sessionId: z.number().int().positive(),
  password: z.string().max(100).optional(),
});

const roomSyncSchema = z.object({
  sessionId: z.number().int().positive().optional(),
  lastChatId: z.number().int().min(0).default(0),
  lastRollId: z.number().int().min(0).default(0),
});

const chatSendSchema = z.object({
  channel: z.enum(['ic', 'ooc']),
  body: z.string().trim().min(1).max(2000),
  characterId: z.number().int().positive().nullable().optional(),
});

const chatWhisperSchema = z.object({
  recipientId: z.number().int().positive(),
  body: z.string().trim().min(1).max(2000),
});

const chatRemoveSchema = z.object({
  messageId: z.number().int().positive(),
});

const diceRollSchema = z.object({
  formula: z.string().trim().min(1).max(60),
  label: z.string().trim().max(80).nullable().optional(),
  visibility: z.enum(['public', 'gm_only']).optional(),
});

const scenePublishSchema = z.object({
  sceneId: z.number().int().positive(),
});

const sessionControlSchema = z.object({
  sessionId: z.number().int().positive(),
});

const kickSchema = z.object({
  userId: z.number().int().positive(),
});

const muteSchema = z.object({
  userId: z.number().int().positive(),
  muted: z.boolean(),
});

const lockChatSchema = z.object({
  locked: z.boolean(),
});

const boardMoveSchema = z.object({
  tokenId: z.number().int().positive(),
  x: z.number().min(0).max(5000),
  y: z.number().min(0).max(5000),
});

type AckFn = (payload: { ok: true; data?: unknown } | { ok: false; error: { code: string; message: string } }) => void;

function ackOk(ack: unknown, data?: unknown): void {
  if (typeof ack === 'function') {
    (ack as AckFn)({ ok: true, data });
  }
}

function ackErr(ack: unknown, code: string, message: string): void {
  if (typeof ack === 'function') {
    (ack as AckFn)({ ok: false, error: { code, message } });
  }
}

export function attachSocketGateway(httpServer: HttpServer): SocketIOServer {
  const io = new SocketIOServer(httpServer, {
    cors: {
      origin:
        env.nodeEnv !== 'production'
          ? [env.corsOrigin, 'http://localhost:4200', 'http://127.0.0.1:4200', 'http://localhost:8100']
          : env.corsOrigin,
      credentials: true,
    },
  });

  setNotificationIo(io);

  // Track online participants per session with 15s disconnect grace period
  const sessionPresence = new Map<number, Map<number, { userId: number; username: string; displayName: string; isOwner: boolean; socketCount: number }>>();
  const sessionMuted = new Map<number, Set<number>>();
  const disconnectTimers = new Map<string, NodeJS.Timeout>();
  const chatRateBuckets = new Map<number, number[]>();

  io.use((socket, next) => {
    const token =
      typeof socket.handshake.auth?.token === 'string'
        ? socket.handshake.auth.token
        : undefined;
    if (!token) {
      return next(new Error('UNAUTHENTICATED'));
    }
    try {
      const user = verifyAccessToken(token);
      (socket.data as SocketState).user = user;
      next();
    } catch {
      next(new Error('UNAUTHENTICATED'));
    }
  });

  io.on('connection', (socket: Socket) => {
    const state = socket.data as SocketState;
    socket.join(`user:${state.user.id}`);

    const getParticipantsList = (sessionId: number) => {
      const map = sessionPresence.get(sessionId);
      if (!map) return [];
      const mutedSet = sessionMuted.get(sessionId);
      return Array.from(map.values()).map(({ userId, username, displayName, isOwner }) => ({
        userId,
        username,
        displayName,
        isOwner,
        muted: mutedSet?.has(userId) ?? false,
        status: 'online',
      }));
    };

    const leaveCurrentRoom = (immediate = false) => {
      const sid = state.sessionId;
      if (!sid) return;
      socket.leave(`session:${sid}`);
      const key = `${sid}:${state.user.id}`;
      const map = sessionPresence.get(sid);
      const entry = map?.get(state.user.id);
      if (entry) {
        entry.socketCount = Math.max(0, entry.socketCount - 1);
        if (entry.socketCount === 0) {
          const pendingTimer = disconnectTimers.get(key);
          if (pendingTimer) {
            clearTimeout(pendingTimer);
            disconnectTimers.delete(key);
          }

          if (immediate) {
            map?.delete(state.user.id);
            io.to(`session:${sid}`).emit('presence:update', {
              userId: state.user.id,
              status: 'offline',
            });
          } else {
            const timer = setTimeout(() => {
              const curMap = sessionPresence.get(sid);
              const cur = curMap?.get(state.user.id);
              if (cur && cur.socketCount === 0) {
                curMap?.delete(state.user.id);
                io.to(`session:${sid}`).emit('presence:update', {
                  userId: state.user.id,
                  status: 'offline',
                });
              }
              disconnectTimers.delete(key);
            }, 15000);
            disconnectTimers.set(key, timer);
          }
        }
      }
      state.sessionId = undefined;
    };

    socket.on('room:join', async (raw, ack) => {
      try {
        const parsed = roomJoinSchema.safeParse(raw);
        if (!parsed.success) {
          return ackErr(ack, 'VALIDATION_ERROR', 'Invalid room:join payload.');
        }
        const { sessionId, password } = parsed.data;

        const sessions = await query<DbRow[]>(
          `SELECT s.*, c.owner_id, c.title AS campaign_title,
                  gr.id AS room_id, gr.name AS room_name, gr.password_hash, gr.active_scene_id, gr.chat_locked
           FROM sessions s
           JOIN campaigns c ON c.id = s.campaign_id
           LEFT JOIN game_rooms gr ON gr.id = s.room_id
           WHERE s.id = ? AND c.deleted_at IS NULL`,
          [sessionId]
        );
        if (sessions.length === 0) {
          return ackErr(ack, 'NOT_FOUND', 'Session not found.');
        }
        const session = sessions[0];
        const isOwner = Number(session.owner_id) === state.user.id;

        const members = await query<DbRow[]>(
          `SELECT id, character_id FROM campaign_members WHERE campaign_id = ? AND user_id = ? AND status = 'active'`,
          [session.campaign_id, state.user.id]
        );
        if (!isOwner && members.length === 0) {
          return ackErr(ack, 'NOT_MEMBER', 'You are not a member of this campaign.');
        }

        if (!isOwner && session.password_hash) {
          if (!password || !(await bcrypt.compare(password, String(session.password_hash)))) {
            return ackErr(ack, 'INVALID_ROOM_PASSWORD', 'Room password is incorrect.');
          }
        }

        if (state.sessionId && state.sessionId !== sessionId) {
          leaveCurrentRoom();
        }

        state.sessionId = sessionId;
        state.campaignId = Number(session.campaign_id);
        state.isOwner = isOwner;
        state.characterId = members[0]?.character_id ? Number(members[0].character_id) : null;

        socket.join(`session:${sessionId}`);
        if (isOwner) {
          socket.join(`session:${sessionId}:gm`);
        }

        const key = `${sessionId}:${state.user.id}`;
        const pendingTimer = disconnectTimers.get(key);
        if (pendingTimer) {
          clearTimeout(pendingTimer);
          disconnectTimers.delete(key);
        }

        const profileRows = await query<DbRow[]>(
          `SELECT display_name FROM profiles WHERE user_id = ?`,
          [state.user.id]
        );
        const displayName = String(profileRows[0]?.display_name || state.user.username);

        if (!sessionPresence.has(sessionId)) {
          sessionPresence.set(sessionId, new Map());
        }
        const map = sessionPresence.get(sessionId)!;
        const existing = map.get(state.user.id);
        if (existing) {
          existing.socketCount += 1;
        } else {
          map.set(state.user.id, {
            userId: state.user.id,
            username: state.user.username,
            displayName,
            isOwner,
            socketCount: 1,
          });
        }

        let activeScene = null;
        if (session.active_scene_id) {
          const sceneRows = await query<DbRow[]>(
            `SELECT * FROM scenes WHERE id = ?`,
            [session.active_scene_id]
          );
          activeScene = sceneRows[0] ?? null;
        }

        const recentChat = await getSessionChatHistory(sessionId, state.user.id, undefined, 50);
        const recentRolls = await getSessionRollHistory(sessionId, state.user.id, undefined, 50);

        const roomState = {
          session: {
            id: Number(session.id),
            campaignId: Number(session.campaign_id),
            campaignTitle: session.campaign_title,
            title: session.title,
            status: session.status,
            roomName: session.room_name,
            chatLocked: Boolean(session.chat_locked),
          },
          activeScene,
          participants: getParticipantsList(sessionId),
          recentChat,
          recentRolls,
        };

        socket.emit('room:state', roomState);
        io.to(`session:${sessionId}`).emit('presence:update', {
          userId: state.user.id,
          username: state.user.username,
          displayName,
          isOwner,
          muted: sessionMuted.get(sessionId)?.has(state.user.id) ?? false,
          status: 'online',
        });

        ackOk(ack, roomState);
      } catch (err) {
        ackErr(ack, 'INTERNAL_ERROR', (err as Error).message);
      }
    });

    socket.on('room:sync', async (raw, ack) => {
      try {
        const parsed = roomSyncSchema.safeParse(raw);
        if (!parsed.success) {
          return ackErr(ack, 'VALIDATION_ERROR', 'Invalid room:sync payload.');
        }
        const sessionId = parsed.data.sessionId ?? state.sessionId;
        if (!sessionId) {
          return ackErr(ack, 'NOT_IN_ROOM', 'Join a session room first.');
        }

        const whisperCond = "AND (cm.channel <> 'gm_whisper' OR cm.recipient_id = ? OR cm.user_id = ?)";
        const chatParams: unknown[] = [sessionId, state.user.id, state.user.id, parsed.data.lastChatId];

        const missedChat = await query<DbRow[]>(
          `SELECT cm.id, cm.session_id, cm.user_id, cm.character_id, cm.channel, cm.recipient_id,
                  CASE WHEN cm.is_removed THEN '[message removed]' ELSE cm.body END AS body,
                  cm.is_removed, cm.created_at,
                  u.username, p.display_name, ch.name AS character_name,
                  ru.username AS recipient_username, rp.display_name AS recipient_display_name
           FROM chat_messages cm
           JOIN users u ON u.id = cm.user_id
           JOIN profiles p ON p.user_id = u.id
           LEFT JOIN characters ch ON ch.id = cm.character_id
           LEFT JOIN users ru ON ru.id = cm.recipient_id
           LEFT JOIN profiles rp ON rp.user_id = ru.id
           WHERE cm.session_id = ? ${whisperCond} AND cm.id > ?
           ORDER BY cm.id ASC LIMIT 200`,
          chatParams
        );

        const visCond = state.isOwner ? '' : "AND dr.visibility = 'public'";
        const missedRolls = await query<DbRow[]>(
          `SELECT dr.*, u.username, p.display_name, ch.name AS character_name
           FROM dice_rolls dr
           JOIN users u ON u.id = dr.user_id
           JOIN profiles p ON p.user_id = u.id
           LEFT JOIN characters ch ON ch.id = dr.character_id
           WHERE dr.session_id = ? ${visCond} AND dr.id > ?
           ORDER BY dr.id ASC LIMIT 200`,
          [sessionId, parsed.data.lastRollId]
        );

        const sceneRows = await query<DbRow[]>(
          `SELECT sc.* FROM sessions s
           JOIN game_rooms gr ON gr.id = s.room_id
           JOIN scenes sc ON sc.id = gr.active_scene_id
           WHERE s.id = ?`,
          [sessionId]
        );

        ackOk(ack, {
          missedChat,
          missedRolls: missedRolls.map((r) => ({
            ...r,
            results: typeof r.results === 'string' ? JSON.parse(r.results) : r.results,
          })),
          activeScene: sceneRows[0] ?? null,
        });
      } catch (err) {
        ackErr(ack, 'INTERNAL_ERROR', (err as Error).message);
      }
    });

    socket.on('room:leave', (_raw, ack) => {
      leaveCurrentRoom(true);
      ackOk(ack, { left: true });
    });

    socket.on('chat:send', async (raw, ack) => {
      try {
        if (!state.sessionId) return ackErr(ack, 'NOT_IN_ROOM', 'Join a session room first.');
        const parsed = chatSendSchema.safeParse(raw);
        if (!parsed.success) return ackErr(ack, 'VALIDATION_ERROR', 'Invalid message.');

        if (!state.isOwner) {
          if (sessionMuted.get(state.sessionId)?.has(state.user.id)) {
            return ackErr(ack, 'MUTED', 'You are currently muted by the Game Master.');
          }
          const lockRows = await query<DbRow[]>(
            `SELECT gr.chat_locked FROM sessions s
             JOIN game_rooms gr ON gr.id = s.room_id
             WHERE s.id = ?`,
            [state.sessionId]
          );
          if (Boolean(lockRows[0]?.chat_locked)) {
            return ackErr(ack, 'CHAT_LOCKED', 'Room chat is currently locked by the Game Master.');
          }
        }

        // Backpressure: max 5 messages per 3 seconds
        const now = Date.now();
        const bucket = (chatRateBuckets.get(state.user.id) ?? []).filter((t) => now - t < 3000);
        if (bucket.length >= 5) {
          return ackErr(ack, 'RATE_LIMITED', 'Slow down your chat messages.');
        }
        bucket.push(now);
        chatRateBuckets.set(state.user.id, bucket);

        const { channel, body } = parsed.data;
        const charId = parsed.data.characterId ?? state.characterId ?? null;

        const res = await execute(
          `INSERT INTO chat_messages (session_id, user_id, character_id, channel, body)
           VALUES (?, ?, ?, ?, ?) RETURNING id`,
          [state.sessionId, state.user.id, charId, channel, body]
        );

        const rows = await query<DbRow[]>(
          `SELECT cm.id, cm.session_id, cm.user_id, cm.character_id, cm.channel, cm.recipient_id, cm.body, cm.is_removed, cm.created_at,
                  u.username, p.display_name, ch.name AS character_name
           FROM chat_messages cm
           JOIN users u ON u.id = cm.user_id
           JOIN profiles p ON p.user_id = u.id
           LEFT JOIN characters ch ON ch.id = cm.character_id
           WHERE cm.id = ?`,
          [res.insertId]
        );

        const msg = rows[0];
        io.to(`session:${state.sessionId}`).emit('chat:message', msg);
        ackOk(ack, msg);
      } catch (err) {
        ackErr(ack, 'INTERNAL_ERROR', (err as Error).message);
      }
    });

    const handleDirectMessage = async (raw: unknown, ack: unknown) => {
      try {
        if (!state.sessionId || !state.campaignId) {
          return ackErr(ack, 'NOT_IN_ROOM', 'Join a session room first.');
        }
        if (!state.isOwner && sessionMuted.get(state.sessionId)?.has(state.user.id)) {
          return ackErr(ack, 'MUTED', 'You are currently muted by the Game Master.');
        }
        const parsed = chatWhisperSchema.safeParse(raw);
        if (!parsed.success) return ackErr(ack, 'VALIDATION_ERROR', 'Invalid direct message payload.');
        if (parsed.data.recipientId === state.user.id) {
          return ackErr(ack, 'VALIDATION_ERROR', 'Cannot send a direct message to yourself.');
        }

        const recipientRows = await query<DbRow[]>(
          `SELECT u.id FROM users u
           WHERE u.id = ? AND (
             u.id = (SELECT owner_id FROM campaigns WHERE id = ?)
             OR EXISTS (SELECT 1 FROM campaign_members cm WHERE cm.campaign_id = ? AND cm.user_id = u.id AND cm.status = 'active')
           )`,
          [parsed.data.recipientId, state.campaignId, state.campaignId]
        );
        if (recipientRows.length === 0) {
          return ackErr(ack, 'NOT_MEMBER', 'Recipient is not part of this campaign.');
        }

        const res = await execute(
          `INSERT INTO chat_messages (session_id, user_id, character_id, channel, recipient_id, body)
           VALUES (?, ?, ?, 'gm_whisper', ?, ?) RETURNING id`,
          [state.sessionId, state.user.id, state.characterId ?? null, parsed.data.recipientId, parsed.data.body]
        );
        const rows = await query<DbRow[]>(
          `SELECT cm.id, cm.session_id, cm.user_id, cm.character_id, cm.channel, cm.recipient_id, cm.body, cm.is_removed, cm.created_at,
                  u.username, p.display_name, ch.name AS character_name,
                  ru.username AS recipient_username, rp.display_name AS recipient_display_name
           FROM chat_messages cm
           JOIN users u ON u.id = cm.user_id
           JOIN profiles p ON p.user_id = u.id
           LEFT JOIN characters ch ON ch.id = cm.character_id
           LEFT JOIN users ru ON ru.id = cm.recipient_id
           LEFT JOIN profiles rp ON rp.user_id = ru.id
           WHERE cm.id = ?`,
          [res.insertId]
        );
        const msg = rows[0];
        io.to(`user:${state.user.id}`).to(`user:${parsed.data.recipientId}`).emit('chat:message', msg);
        ackOk(ack, msg);
      } catch (err) {
        ackErr(ack, 'INTERNAL_ERROR', (err as Error).message);
      }
    };

    socket.on('chat:whisper', handleDirectMessage);
    socket.on('chat:dm', handleDirectMessage);

    socket.on('chat:remove', async (raw, ack) => {
      try {
        if (!state.sessionId) return ackErr(ack, 'NOT_IN_ROOM', 'Join a session room first.');
        if (!state.isOwner) return ackErr(ack, 'NOT_CAMPAIGN_OWNER', 'Only the GM can remove messages.');
        const parsed = chatRemoveSchema.safeParse(raw);
        if (!parsed.success) return ackErr(ack, 'VALIDATION_ERROR', 'Invalid messageId.');

        await execute(
          `UPDATE chat_messages SET is_removed = TRUE WHERE id = ? AND session_id = ?`,
          [parsed.data.messageId, state.sessionId]
        );
        io.to(`session:${state.sessionId}`).emit('chat:removed', {
          messageId: parsed.data.messageId,
        });
        ackOk(ack, { messageId: parsed.data.messageId });
      } catch (err) {
        ackErr(ack, 'INTERNAL_ERROR', (err as Error).message);
      }
    });

    socket.on('dice:roll', async (raw, ack) => {
      try {
        if (!state.sessionId) return ackErr(ack, 'NOT_IN_ROOM', 'Join a session room first.');
        const parsed = diceRollSchema.safeParse(raw);
        if (!parsed.success) return ackErr(ack, 'VALIDATION_ERROR', 'Invalid dice roll request.');

        // Server ignores any client-supplied total/results and computes authoritatively
        const evaluated = evaluateDiceFormula(parsed.data.formula);
        const visibility =
          state.isOwner && parsed.data.visibility === 'gm_only' ? 'gm_only' : 'public';

        const res = await execute(
          `INSERT INTO dice_rolls (session_id, user_id, character_id, formula, label, results, total, visibility)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?) RETURNING id`,
          [
            state.sessionId,
            state.user.id,
            state.characterId ?? null,
            evaluated.formula,
            parsed.data.label ?? null,
            JSON.stringify(evaluated.results),
            evaluated.total,
            visibility,
          ]
        );

        const rows = await query<DbRow[]>(
          `SELECT dr.*, u.username, p.display_name, ch.name AS character_name
           FROM dice_rolls dr
           JOIN users u ON u.id = dr.user_id
           JOIN profiles p ON p.user_id = u.id
           LEFT JOIN characters ch ON ch.id = dr.character_id
           WHERE dr.id = ?`,
          [res.insertId]
        );
        const rollRow = {
          ...rows[0],
          results: evaluated.results,
        };

        if (visibility === 'gm_only') {
          io.to(`session:${state.sessionId}:gm`).emit('dice:result', rollRow);
        } else {
          io.to(`session:${state.sessionId}`).emit('dice:result', rollRow);
        }
        ackOk(ack, rollRow);
      } catch (err) {
        const message = (err as Error).message || 'Invalid dice formula.';
        ackErr(ack, 'VALIDATION_ERROR', message);
      }
    });

    socket.on('scene:publish', async (raw, ack) => {
      try {
        if (!state.sessionId || !state.campaignId) {
          return ackErr(ack, 'NOT_IN_ROOM', 'Join a session room first.');
        }
        if (!state.isOwner) {
          return ackErr(ack, 'NOT_CAMPAIGN_OWNER', 'Only the GM can publish scenes.');
        }
        const parsed = scenePublishSchema.safeParse(raw);
        if (!parsed.success) return ackErr(ack, 'VALIDATION_ERROR', 'Invalid sceneId.');

        const scenes = await query<DbRow[]>(
          `SELECT * FROM scenes WHERE id = ? AND campaign_id = ?`,
          [parsed.data.sceneId, state.campaignId]
        );
        if (scenes.length === 0) return ackErr(ack, 'NOT_FOUND', 'Scene not found.');

        await execute(`UPDATE scenes SET status = 'published' WHERE id = ?`, [parsed.data.sceneId]);
        await execute(`UPDATE game_rooms SET active_scene_id = ? WHERE campaign_id = ?`, [
          parsed.data.sceneId,
          state.campaignId,
        ]);

        const updated = (
          await query<DbRow[]>(`SELECT * FROM scenes WHERE id = ?`, [parsed.data.sceneId])
        )[0];

        io.to(`session:${state.sessionId}`).emit('scene:changed', { scene: updated });
        ackOk(ack, { scene: updated });
      } catch (err) {
        ackErr(ack, 'INTERNAL_ERROR', (err as Error).message);
      }
    });

    for (const action of ['start', 'pause', 'resume', 'end'] as const) {
      socket.on(`session:${action}`, async (raw, ack) => {
        try {
          if (!state.isOwner) {
            return ackErr(ack, 'NOT_CAMPAIGN_OWNER', 'Only the GM can control the session.');
          }
          const parsed = sessionControlSchema.safeParse(raw);
          if (!parsed.success) return ackErr(ack, 'VALIDATION_ERROR', 'Invalid sessionId.');
          const status =
            action === 'start' || action === 'resume'
              ? 'live'
              : action === 'pause'
              ? 'paused'
              : 'ended';
          await execute(`UPDATE sessions SET status = ? WHERE id = ?`, [
            status,
            parsed.data.sessionId,
          ]);
          io.to(`session:${parsed.data.sessionId}`).emit('session:state', { status });
          ackOk(ack, { status });
        } catch (err) {
          ackErr(ack, 'INTERNAL_ERROR', (err as Error).message);
        }
      });
    }

    socket.on('room:lock_chat', async (raw, ack) => {
      try {
        if (!state.sessionId || !state.campaignId || !state.isOwner) {
          return ackErr(ack, 'NOT_CAMPAIGN_OWNER', 'Only the GM can lock or unlock room chat.');
        }
        const parsed = lockChatSchema.safeParse(raw);
        if (!parsed.success) return ackErr(ack, 'VALIDATION_ERROR', 'Invalid lock_chat payload.');
        await execute(`UPDATE game_rooms SET chat_locked = ? WHERE campaign_id = ?`, [
          parsed.data.locked,
          state.campaignId,
        ]);
        io.to(`session:${state.sessionId}`).emit('room:chat_locked', {
          chatLocked: parsed.data.locked,
        });
        ackOk(ack, { chatLocked: parsed.data.locked });
      } catch (err) {
        ackErr(ack, 'INTERNAL_ERROR', (err as Error).message);
      }
    });

    socket.on('participant:mute', async (raw, ack) => {
      try {
        if (!state.sessionId || !state.isOwner) {
          return ackErr(ack, 'NOT_CAMPAIGN_OWNER', 'Only the GM can mute participants.');
        }
        const parsed = muteSchema.safeParse(raw);
        if (!parsed.success) return ackErr(ack, 'VALIDATION_ERROR', 'Invalid mute payload.');
        if (!sessionMuted.has(state.sessionId)) {
          sessionMuted.set(state.sessionId, new Set());
        }
        const set = sessionMuted.get(state.sessionId)!;
        if (parsed.data.muted) set.add(parsed.data.userId);
        else set.delete(parsed.data.userId);

        io.to(`session:${state.sessionId}`).emit('participant:muted', {
          userId: parsed.data.userId,
          muted: parsed.data.muted,
        });
        ackOk(ack, { userId: parsed.data.userId, muted: parsed.data.muted });
      } catch (err) {
        ackErr(ack, 'INTERNAL_ERROR', (err as Error).message);
      }
    });

    socket.on('participant:kick', async (raw, ack) => {
      try {
        if (!state.sessionId || !state.isOwner) {
          return ackErr(ack, 'NOT_CAMPAIGN_OWNER', 'Only the GM can kick participants.');
        }
        const parsed = kickSchema.safeParse(raw);
        if (!parsed.success) return ackErr(ack, 'VALIDATION_ERROR', 'Invalid userId.');

        sessionPresence.get(state.sessionId)?.delete(parsed.data.userId);
        io.to(`session:${state.sessionId}`).emit('presence:update', {
          userId: parsed.data.userId,
          status: 'offline',
        });
        io.to(`user:${parsed.data.userId}`).emit('participant:kicked', {
          userId: parsed.data.userId,
          sessionId: state.sessionId,
        });
        const targetSockets = await io.in(`user:${parsed.data.userId}`).fetchSockets();
        for (const ts of targetSockets) {
          ts.leave(`session:${state.sessionId}`);
        }
        ackOk(ack, { kicked: parsed.data.userId });
      } catch (err) {
        ackErr(ack, 'INTERNAL_ERROR', (err as Error).message);
      }
    });

    socket.on('board:move', async (raw, ack) => {
      try {
        if (!state.sessionId) return ackErr(ack, 'NOT_IN_ROOM', 'Join a session room first.');
        const parsed = boardMoveSchema.safeParse(raw);
        if (!parsed.success) return ackErr(ack, 'VALIDATION_ERROR', 'Invalid token coordinates.');
        await execute(`UPDATE board_tokens SET x = ?, y = ? WHERE id = ?`, [
          parsed.data.x,
          parsed.data.y,
          parsed.data.tokenId,
        ]);
        io.to(`session:${state.sessionId}`).emit('board:update', parsed.data);
        ackOk(ack, parsed.data);
      } catch (err) {
        ackErr(ack, 'INTERNAL_ERROR', (err as Error).message);
      }
    });

    socket.on('disconnect', () => {
      leaveCurrentRoom();
    });
  });

  return io;
}
