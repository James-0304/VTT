import { Injectable, effect, inject, signal } from '@angular/core';
import { io, Socket } from 'socket.io-client';
import { environment } from '../../../environments/environment';
import { AuthService } from './auth.service';
import { ToastService } from './toast.service';
import { ChatMessage, DiceRoll, NotificationItem, Scene } from '../models/api.models';

export interface RoomParticipant {
  userId: number;
  username: string;
  displayName: string;
  isOwner: boolean;
  muted?: boolean;
  status: 'online' | 'offline';
}

export interface RoomState {
  session: {
    id: number;
    campaignId: number;
    campaignTitle: string;
    title: string;
    status: 'scheduled' | 'live' | 'paused' | 'ended' | 'cancelled';
    roomName: string;
    chatLocked: boolean;
  };
  activeScene: Scene | null;
  participants: RoomParticipant[];
  recentChat: ChatMessage[];
  recentRolls: DiceRoll[];
}

interface AckPayload<T = unknown> {
  ok: boolean;
  data?: T;
  error?: { code: string; message: string };
}

@Injectable({ providedIn: 'root' })
export class SocketService {
  private readonly auth = inject(AuthService);
  private readonly toast = inject(ToastService);

  private socket: Socket | null = null;
  private connectedToken: string | null = null;
  private activeSessionId: number | null = null;

  readonly connected = signal(false);
  readonly roomState = signal<RoomState | null>(null);
  readonly activeScene = signal<Scene | null>(null);
  readonly sessionStatus = signal<string>('scheduled');
  readonly participants = signal<RoomParticipant[]>([]);
  readonly chatMessages = signal<ChatMessage[]>([]);
  readonly diceRolls = signal<DiceRoll[]>([]);
  readonly liveNotifications = signal<NotificationItem[]>([]);
  readonly chatLocked = signal(false);
  readonly kickedSessionId = signal<number | null>(null);

  constructor() {
    effect(() => {
      const token = this.auth.accessToken();
      if (!token && this.socket) {
        this.disconnect();
      } else if (token && this.socket && this.connectedToken !== token) {
        const sid = this.activeSessionId;
        this.disconnect();
        this.connect();
        if (sid) {
          void this.joinRoom(sid).catch(() => undefined);
        }
      }
    });
  }

  connect(): void {
    const token = this.auth.accessToken();
    if (!token) return;
    if (this.socket && this.connectedToken === token) return;
    if (this.socket) {
      this.disconnect();
    }

    const url = environment.socketUrl || window.location.origin;
    this.connectedToken = token;
    this.socket = io(url, {
      auth: { token },
      transports: ['websocket', 'polling'],
      reconnection: true,
    });

    this.socket.on('connect', () => {
      this.connected.set(true);
      if (this.activeSessionId) {
        const lastChatId = this.chatMessages().at(-1)?.id ?? 0;
        const lastRollId = this.diceRolls().at(-1)?.id ?? 0;
        this.emitWithAck<{ missedChat: ChatMessage[]; missedRolls: DiceRoll[]; activeScene: Scene | null }>(
          'room:sync',
          { sessionId: this.activeSessionId, lastChatId, lastRollId }
        )
          .then((sync) => {
            if (sync.missedChat?.length) {
              this.chatMessages.update((list) => [...list, ...sync.missedChat]);
            }
            if (sync.missedRolls?.length) {
              this.diceRolls.update((list) => [...list, ...sync.missedRolls]);
            }
            if (sync.activeScene) {
              this.activeScene.set(sync.activeScene);
            }
          })
          .catch(() => undefined);
      }
    });

    this.socket.on('disconnect', () => {
      this.connected.set(false);
    });

    this.socket.on('room:state', (state: RoomState) => {
      this.roomState.set(state);
      this.activeScene.set(state.activeScene);
      this.sessionStatus.set(state.session.status);
      this.chatLocked.set(Boolean(state.session.chatLocked));
      this.participants.set(state.participants);
      this.chatMessages.set(state.recentChat);
      this.diceRolls.set(state.recentRolls);
    });

    this.socket.on('presence:update', (update: RoomParticipant) => {
      this.participants.update((list) => {
        if (update.status === 'offline') {
          return list.filter((p) => p.userId !== update.userId);
        }
        const exists = list.some((p) => p.userId === update.userId);
        return exists
          ? list.map((p) => (p.userId === update.userId ? update : p))
          : [...list, update];
      });
    });

    this.socket.on('chat:message', (msg: ChatMessage) => {
      this.chatMessages.update((list) =>
        list.some((m) => m.id === msg.id) ? list : [...list, msg]
      );
    });

    this.socket.on('chat:removed', ({ messageId }: { messageId: number }) => {
      this.chatMessages.update((list) =>
        list.map((m) => (m.id === messageId ? { ...m, is_removed: 1, body: '[message removed]' } : m))
      );
    });

    this.socket.on('dice:result', (roll: DiceRoll) => {
      this.diceRolls.update((list) =>
        list.some((r) => r.id === roll.id) ? list : [...list, roll]
      );
    });

    this.socket.on('scene:changed', ({ scene }: { scene: Scene }) => {
      this.activeScene.set(scene);
    });

    this.socket.on('session:state', ({ status }: { status: string }) => {
      this.sessionStatus.set(status);
    });

    this.socket.on('room:chat_locked', ({ chatLocked }: { chatLocked: boolean }) => {
      this.chatLocked.set(chatLocked);
    });

    this.socket.on('participant:muted', ({ userId, muted }: { userId: number; muted: boolean }) => {
      this.participants.update((list) =>
        list.map((p) => (p.userId === userId ? { ...p, muted } : p))
      );
    });

    this.socket.on('participant:kicked', ({ userId, sessionId }: { userId: number; sessionId?: number }) => {
      const me = this.auth.currentUser()?.id;
      if (me && Number(me) === Number(userId)) {
        this.kickedSessionId.set(sessionId ?? this.activeSessionId ?? -1);
        this.activeSessionId = null;
        this.roomState.set(null);
      }
    });

    this.socket.on('notification:new', (notif: NotificationItem) => {
      this.liveNotifications.update((list) => [notif, ...list]);
      this.toast.info(notif.title, notif.body ?? undefined);
    });
  }

  disconnect(): void {
    if (this.socket) {
      this.socket.disconnect();
      this.socket = null;
    }
    this.connectedToken = null;
    this.activeSessionId = null;
    this.connected.set(false);
    this.roomState.set(null);
    this.activeScene.set(null);
    this.sessionStatus.set('scheduled');
    this.participants.set([]);
    this.chatMessages.set([]);
    this.diceRolls.set([]);
    this.liveNotifications.set([]);
    this.chatLocked.set(false);
    this.kickedSessionId.set(null);
  }

  private emitWithAck<T>(event: string, payload: unknown): Promise<T> {
    if (!this.socket) {
      this.connect();
    }
    return new Promise((resolve, reject) => {
      if (!this.socket) {
        reject(new Error('Socket not connected.'));
        return;
      }
      this.socket.emit(event, payload, (res: AckPayload<T>) => {
        if (res?.ok) {
          resolve(res.data as T);
        } else {
          reject(new Error(res?.error?.message || 'Realtime action failed.'));
        }
      });
    });
  }

  async joinRoom(sessionId: number, password?: string): Promise<RoomState> {
    this.connect();
    this.kickedSessionId.set(null);
    this.activeSessionId = sessionId;
    const state = await this.emitWithAck<RoomState>('room:join', { sessionId, password });
    this.roomState.set(state);
    this.activeScene.set(state.activeScene);
    this.sessionStatus.set(state.session.status);
    this.chatLocked.set(Boolean(state.session.chatLocked));
    this.participants.set(state.participants);
    this.chatMessages.set(state.recentChat);
    this.diceRolls.set(state.recentRolls);
    return state;
  }

  async leaveRoom(): Promise<void> {
    if (this.activeSessionId && this.socket) {
      await this.emitWithAck('room:leave', { sessionId: this.activeSessionId }).catch(() => undefined);
    }
    this.activeSessionId = null;
    this.roomState.set(null);
    this.chatLocked.set(false);
  }

  sendChat(channel: 'ic' | 'ooc', body: string, characterId?: number | null) {
    return this.emitWithAck<ChatMessage>('chat:send', { channel, body, characterId });
  }

  sendDirectMessage(recipientId: number, body: string) {
    return this.emitWithAck<ChatMessage>('chat:dm', { recipientId, body });
  }

  removeChat(messageId: number) {
    return this.emitWithAck('chat:remove', { messageId });
  }

  lockChat(locked: boolean) {
    return this.emitWithAck<{ chatLocked: boolean }>('room:lock_chat', { locked });
  }

  muteParticipant(userId: number, muted: boolean) {
    return this.emitWithAck<{ userId: number; muted: boolean }>('participant:mute', { userId, muted });
  }

  kickParticipant(userId: number) {
    return this.emitWithAck<{ kicked: number }>('participant:kick', { userId });
  }

  rollDice(formula: string, label?: string | null, visibility: 'public' | 'gm_only' = 'public') {
    return this.emitWithAck<DiceRoll>('dice:roll', { formula, label, visibility });
  }

  publishScene(sceneId: number) {
    return this.emitWithAck<{ scene: Scene }>('scene:publish', { sceneId });
  }

  controlSession(action: 'start' | 'pause' | 'resume' | 'end', sessionId: number) {
    return this.emitWithAck<{ status: string }>(`session:${action}`, { sessionId });
  }
}
