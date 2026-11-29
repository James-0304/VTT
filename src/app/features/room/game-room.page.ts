import { Component, OnDestroy, OnInit, computed, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { ApiService } from '../../core/services/api.service';
import { AuthService } from '../../core/services/auth.service';
import { SocketService } from '../../core/services/socket.service';
import { ToastService } from '../../core/services/toast.service';
import { Character, GameSession, Scene } from '../../core/models/api.models';
import { QbLiveDotComponent } from '../../shared/components/qb-live-dot.component';
import { QbStatusChipComponent } from '../../shared/components/qb-status-chip.component';
import { QbDieSvgComponent } from '../../shared/components/qb-die-svg.component';
import { QbButtonComponent } from '../../shared/components/qb-button.component';

@Component({
  selector: 'app-game-room-page',
  standalone: true,
  imports: [
    DatePipe,
    FormsModule,
    QbLiveDotComponent,
    QbStatusChipComponent,
    QbDieSvgComponent,
    QbButtonComponent,
  ],
  template: `
    <div class="d-flex flex-column" style="min-height: 100vh; background: var(--qb-night);">
      <!-- Top Bar (no global nav) -->
      <header class="px-3 py-2 d-flex flex-wrap align-items-center justify-content-between gap-2 border-bottom" style="background: var(--qb-surface-1); border-color: var(--qb-line) !important;">
        <div class="d-flex align-items-center gap-3">
          <strong class="qb-h3 mb-0" style="font-size: 1.05rem;">
            {{ socket.roomState()?.session?.title || sessionDetail()?.title || 'Game Room' }}
          </strong>
          @if (socket.sessionStatus() === 'live') {
            <qb-live-dot />
          } @else {
            <qb-status-chip [status]="socket.sessionStatus()" />
          }
          <span class="qb-small qb-mono" style="color: var(--qb-text-muted);">
            {{ socket.participants().length }} online
          </span>
        </div>

        <div class="d-flex align-items-center gap-2">
          @if (isOwner()) {
            @if (socket.sessionStatus() !== 'live') {
              <qb-button variant="gm" (clicked)="control('start')">Start</qb-button>
            } @else {
              <qb-button variant="secondary" (clicked)="control('pause')">Pause</qb-button>
              <qb-button variant="danger" (clicked)="control('end')">End</qb-button>
            }
          }
          <qb-button variant="secondary" (clicked)="leaveRoom()">Leave room</qb-button>
        </div>
      </header>

      <!-- Mobile Segmented Control -->
      <div class="d-flex d-lg-none gap-1 p-2 border-bottom" style="background: var(--qb-surface-1); border-color: var(--qb-line) !important;">
        @for (tab of ['scene', 'chat', 'dice', 'sheet']; track tab) {
          <button
            type="button"
            class="qb-btn flex-grow-1 py-1 qb-small text-capitalize"
            style="min-height: 36px;"
            [class.qb-btn-primary]="mobilePanel() === tab"
            [class.qb-btn-secondary]="mobilePanel() !== tab"
            (click)="mobilePanel.set($any(tab))"
          >
            {{ tab }}
          </button>
        }
      </div>

      <!-- Main Stage + Chat -->
      <div class="flex-grow-1 row g-0">
        <!-- SCENE STAGE -->
        <section
          class="col-lg-8 p-4 d-flex flex-column justify-content-between border-end"
          style="border-color: var(--qb-line) !important;"
          [class.d-none]="mobilePanel() !== 'scene'"
          [class.d-lg-flex]="true"
          aria-label="Scene stage"
        >
          <div>
            @if (socket.activeScene(); as scene) {
              <div class="d-flex flex-wrap justify-content-between align-items-start gap-3 mb-3">
                <div>
                  <h1 class="qb-h1 mb-1">{{ scene.title }}</h1>
                  @if (scene.location_text || scene.environment_text) {
                    <div class="qb-small" style="color: var(--qb-cyan);">
                      {{ scene.location_text }} {{ scene.environment_text ? '· ' + scene.environment_text : '' }}
                    </div>
                  }
                </div>
                @if (isOwner() && gmScenes().length > 0) {
                  <select class="qb-input" style="max-width: 240px;" (change)="onPublishScene($event)">
                    <option value="">Switch active scene...</option>
                    @for (sc of gmScenes(); track sc.id) {
                      <option [value]="sc.id" [selected]="sc.id === scene.id">{{ sc.title }}</option>
                    }
                  </select>
                }
              </div>

              @if (scene.image_url) {
                <div class="qb-cover-16x9 mb-3" style="max-height: 280px;">
                  <img [src]="scene.image_url" [alt]="scene.title" />
                </div>
              }

              <div class="p-4 rounded" style="background: var(--qb-surface-1); border-left: 4px solid var(--qb-violet);">
                <p class="qb-narration mb-0">{{ scene.description }}</p>
              </div>
            } @else {
              <div class="qb-panel text-center py-5">
                <h2 class="qb-h2 mb-2">Waiting for the Game Master’s scene</h2>
                <p class="qb-small mb-3" style="color: var(--qb-text-muted);">
                  The scene stage updates live as soon as the GM publishes a scene.
                </p>
                @if (isOwner() && gmScenes().length > 0) {
                  <select class="qb-input mx-auto" style="max-width: 280px;" (change)="onPublishScene($event)">
                    <option value="">Publish a scene...</option>
                    @for (sc of gmScenes(); track sc.id) {
                      <option [value]="sc.id">{{ sc.title }}</option>
                    }
                  </select>
                }
              </div>
            }
          </div>

          <!-- Party Strip -->
          <div class="mt-4 pt-3 d-flex flex-wrap align-items-center gap-2 border-top" style="border-color: var(--qb-line) !important;">
            <span class="qb-caption me-2" style="color: var(--qb-text-muted);">Party online:</span>
            @for (p of socket.participants(); track p.userId) {
              <span
                class="px-2 py-1 rounded-pill qb-caption d-inline-flex align-items-center gap-1"
                style="background: var(--qb-surface-2); border: 1px solid var(--qb-line);"
                [style.border-color]="p.isOwner ? 'var(--qb-violet)' : 'var(--qb-line)'"
              >
                <span class="rounded-circle d-inline-block" style="width: 7px; height: 7px; background: var(--qb-success);"></span>
                <span>{{ p.displayName }}</span>
                @if (p.isOwner) {
                  <span style="color: var(--qb-violet);">(GM)</span>
                }
              </span>
            }
          </div>
        </section>

        <!-- CHAT + ROLL LOG -->
        <aside
          class="col-lg-4 d-flex flex-column"
          style="background: var(--qb-surface-1); max-height: calc(100vh - 126px);"
          [class.d-none]="mobilePanel() !== 'chat'"
          [class.d-lg-flex]="true"
        >
          <div class="p-2 d-flex gap-2 border-bottom" style="border-color: var(--qb-line) !important;">
            <button
              type="button"
              class="qb-btn flex-grow-1 py-1 qb-small"
              style="min-height: 36px;"
              [class.qb-btn-primary]="chatChannel() === 'ic'"
              [class.qb-btn-secondary]="chatChannel() !== 'ic'"
              (click)="chatChannel.set('ic')"
            >
              In-character
            </button>
            <button
              type="button"
              class="qb-btn flex-grow-1 py-1 qb-small"
              style="min-height: 36px;"
              [class.qb-btn-primary]="chatChannel() === 'ooc'"
              [class.qb-btn-secondary]="chatChannel() !== 'ooc'"
              (click)="chatChannel.set('ooc')"
            >
              Out-of-character
            </button>
          </div>

          <div class="flex-grow-1 overflow-auto p-3 d-flex flex-column gap-2" role="log" aria-live="polite">
            @for (msg of filteredChat(); track msg.id) {
              <div
                class="p-2 rounded"
                [style.background]="msg.channel === 'ic' ? 'var(--qb-surface-2)' : 'transparent'"
                [style.border-left]="msg.channel === 'gm_whisper' ? '3px solid var(--qb-violet)' : 'none'"
              >
                <div class="d-flex justify-content-between align-items-center mb-1">
                  <span
                    class="qb-caption fw-semibold"
                    [style.color]="msg.channel === 'ic' ? 'var(--qb-flamingo)' : 'var(--qb-cyan)'"
                  >
                    {{ msg.channel === 'ic' && msg.character_name ? msg.character_name : (msg.display_name || msg.username) }}
                  </span>
                  <div class="d-flex align-items-center gap-2">
                    <span class="qb-caption" style="color: var(--qb-text-faint);">
                      {{ msg.created_at | date: 'shortTime' }}
                    </span>
                    @if (isOwner() && !msg.is_removed) {
                      <button
                        type="button"
                        class="btn btn-link p-0 qb-caption"
                        style="color: var(--qb-danger);"
                        (click)="removeChat(msg.id)"
                      >
                        Remove
                      </button>
                    }
                  </div>
                </div>
                <div [class]="msg.channel === 'ic' ? 'qb-body-lg' : 'qb-small'" style="font-size: 0.95rem;">
                  {{ msg.body }}
                </div>
              </div>
            }

            @if (socket.diceRolls().length > 0) {
              <div class="mt-2 pt-2 border-top" style="border-color: var(--qb-line) !important;">
                <div class="qb-caption mb-2" style="color: var(--qb-amber);">Recent dice rolls</div>
                @for (r of socket.diceRolls().slice(-6); track r.id) {
                  <div class="p-2 rounded mb-1 d-flex justify-content-between align-items-center" style="background: var(--qb-surface-2);">
                    <div>
                      <div class="qb-caption" style="color: var(--qb-text-muted);">
                        {{ r.display_name || r.username }} &middot; <span class="qb-mono">{{ r.formula }}</span>
                        @if (r.visibility === 'gm_only') {
                          <span class="ms-1 px-1 rounded" style="background: var(--qb-violet); color: var(--qb-night);">GM only</span>
                        }
                      </div>
                      @if (isNat20(r)) {
                        <span class="qb-caption fw-bold" style="color: var(--qb-success);">Natural 20</span>
                      } @else if (isNat1(r)) {
                        <span class="qb-caption fw-bold" style="color: var(--qb-danger);">Natural 1</span>
                      }
                    </div>
                    <div class="qb-mono fw-bold fs-5" style="color: var(--qb-amber);">{{ r.total }}</div>
                  </div>
                }
              </div>
            }
          </div>

          <form class="p-2 border-top d-flex gap-2" style="border-color: var(--qb-line) !important;" (ngSubmit)="sendChat()">
            <input
              type="text"
              class="qb-input"
              [(ngModel)]="chatText"
              name="chatText"
              [placeholder]="chatChannel() === 'ic' ? 'Speak in character...' : 'Out-of-character chat...'"
              maxlength="2000"
            />
            <qb-button type="submit" variant="primary">Send</qb-button>
          </form>
        </aside>
      </div>

      <!-- DICE TRAY DOCK -->
      <footer
        class="p-2 px-3 border-top d-flex flex-wrap align-items-center justify-content-between gap-2"
        style="background: var(--qb-surface-1); border-color: var(--qb-line) !important;"
        [class.d-none]="mobilePanel() !== 'dice'"
        [class.d-lg-flex]="true"
      >
        <div class="d-flex flex-wrap align-items-center gap-1">
          @for (die of [4, 6, 8, 10, 12, 20, 100]; track die) {
            <button
              type="button"
              class="qb-btn qb-btn-secondary p-1"
              style="min-height: 40px; min-width: 42px;"
              [title]="'Roll 1d' + die"
              (click)="rollQuick(die)"
            >
              <qb-die-svg [sides]="die" [size]="24" />
            </button>
          }
        </div>

        <form class="d-flex flex-wrap align-items-center gap-2" (ngSubmit)="rollFormula()">
          <input
            type="text"
            class="qb-input qb-mono"
            style="width: 150px; min-height: 40px;"
            [(ngModel)]="diceFormula"
            name="diceFormula"
            placeholder="2d20kh1+5"
            aria-label="Dice formula"
          />
          @if (isOwner()) {
            <label class="d-inline-flex align-items-center gap-1 qb-caption" style="color: var(--qb-violet); cursor: pointer;">
              <input type="checkbox" [(ngModel)]="gmOnlyRoll" name="gmOnlyRoll" />
              GM only
            </label>
          }
          <qb-button type="submit" variant="primary">Roll</qb-button>
          <qb-button type="button" variant="secondary" (clicked)="toggleSheet()">Sheet</qb-button>
        </form>

        <div aria-live="assertive" class="qb-mono fw-bold" style="color: var(--qb-amber); min-width: 110px; text-align: right;">
          @if (lastRoll(); as lr) {
            <span>{{ lr.formula }} = {{ lr.total }}</span>
          }
        </div>
      </footer>

      <!-- CHARACTER SHEET DRAWER -->
      @if (showSheet() || mobilePanel() === 'sheet') {
        <div
          class="position-fixed top-0 end-0 h-100 p-4 overflow-auto"
          style="width: min(400px, 100vw); background: var(--qb-surface-1); border-left: 1px solid var(--qb-line); z-index: 1060;"
          role="dialog"
          aria-label="Character sheet"
        >
          <div class="d-flex justify-content-between align-items-center mb-3">
            <h2 class="qb-h3 mb-0">Character sheet</h2>
            <qb-button variant="secondary" (clicked)="showSheet.set(false); mobilePanel.set('scene')">Close</qb-button>
          </div>
          @if (myCharacters().length === 0) {
            <p class="qb-small" style="color: var(--qb-text-muted);">No characters found.</p>
          } @else {
            @for (ch of myCharacters(); track ch.id) {
              <div class="p-3 rounded mb-3" style="background: var(--qb-surface-2); border: 1px solid var(--qb-line);">
                <div class="fw-bold">{{ ch.name }}</div>
                <div class="qb-caption mb-2" style="color: var(--qb-cyan);">{{ ch.class_role }} &middot; Lv {{ ch.level }}</div>
                <div class="qb-small" style="color: var(--qb-text-muted);">{{ ch.background }}</div>
              </div>
            }
          }
        </div>
      }
    </div>
  `,
})
export class GameRoomPage implements OnInit, OnDestroy {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly api = inject(ApiService);
  private readonly auth = inject(AuthService);
  readonly socket = inject(SocketService);
  private readonly toast = inject(ToastService);

  readonly sessionId = signal(0);
  readonly sessionDetail = signal<GameSession | null>(null);
  readonly gmScenes = signal<Scene[]>([]);
  readonly myCharacters = signal<Character[]>([]);
  readonly mobilePanel = signal<'scene' | 'chat' | 'dice' | 'sheet'>('scene');
  readonly chatChannel = signal<'ic' | 'ooc'>('ic');
  readonly showSheet = signal(false);

  chatText = '';
  diceFormula = '1d20';
  gmOnlyRoll = false;

  readonly isOwner = computed(() => {
    const uid = this.auth.currentUser()?.id;
    const ownerId = (this.sessionDetail() as unknown as { owner_id?: number })?.owner_id;
    return Boolean(uid && ownerId && Number(uid) === Number(ownerId));
  });

  readonly filteredChat = computed(() =>
    this.socket.chatMessages().filter((m) => m.channel === this.chatChannel() || m.channel === 'gm_whisper' || m.channel === 'system')
  );

  readonly lastRoll = computed(() => this.socket.diceRolls().at(-1) ?? null);

  async ngOnInit(): Promise<void> {
    const id = Number(this.route.snapshot.paramMap.get('sessionId'));
    this.sessionId.set(id);

    const [sesRes, charRes] = await Promise.all([
      firstValueFrom(this.api.get<GameSession>(`/sessions/${id}`)),
      firstValueFrom(this.api.get<Character[]>('/me/characters')),
    ]);
    this.sessionDetail.set(sesRes.data);
    this.myCharacters.set(charRes.data);

    if (sesRes.data.isOwner) {
      const scRes = await firstValueFrom(this.api.get<Scene[]>(`/campaigns/${sesRes.data.campaign_id}/scenes`));
      this.gmScenes.set(scRes.data);
    }

    await this.socket.joinRoom(id).catch((err) => {
      this.toast.error('Could not join room', err.message);
    });
  }

  ngOnDestroy(): void {
    this.socket.leaveRoom();
  }

  async sendChat(): Promise<void> {
    const body = this.chatText.trim();
    if (!body) return;
    this.chatText = '';
    await this.socket.sendChat(this.chatChannel(), body);
  }

  async removeChat(messageId: number): Promise<void> {
    await this.socket.removeChat(messageId);
  }

  async rollQuick(sides: number): Promise<void> {
    await this.roll(`1d${sides}`);
  }

  async rollFormula(): Promise<void> {
    await this.roll(this.diceFormula);
  }

  private async roll(formula: string): Promise<void> {
    try {
      await this.socket.rollDice(
        formula,
        null,
        this.isOwner() && this.gmOnlyRoll ? 'gm_only' : 'public'
      );
    } catch (err) {
      this.toast.error('Invalid dice formula', (err as Error).message);
    }
  }

  async onPublishScene(event: Event): Promise<void> {
    const sceneId = Number((event.target as HTMLSelectElement).value);
    if (!sceneId) return;
    await this.socket.publishScene(sceneId);
    this.toast.success('Scene published');
  }

  async control(action: 'start' | 'pause' | 'resume' | 'end'): Promise<void> {
    await this.socket.controlSession(action, this.sessionId());
    this.toast.success(`Session ${action}ed`);
  }

  toggleSheet(): void {
    this.showSheet.update((v) => !v);
  }

  async leaveRoom(): Promise<void> {
    await this.socket.leaveRoom();
    await this.router.navigateByUrl('/schedule');
  }

  isNat20(r: { formula: string; results: number[] }): boolean {
    return r.formula.includes('d20') && r.results?.includes(20);
  }

  isNat1(r: { formula: string; results: number[] }): boolean {
    return r.formula.includes('d20') && r.results?.includes(1);
  }
}
