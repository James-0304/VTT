import { Component, OnDestroy, OnInit, computed, effect, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { ApiService } from '../../core/services/api.service';
import { AuthService } from '../../core/services/auth.service';
import { RoomParticipant, SocketService } from '../../core/services/socket.service';
import { ToastService } from '../../core/services/toast.service';
import { CampaignMember, Character, GameSession, Npc, Scene } from '../../core/models/api.models';
import { QbLiveDotComponent } from '../../shared/components/qb-live-dot.component';
import { QbStatusChipComponent } from '../../shared/components/qb-status-chip.component';
import { QbDieSvgComponent } from '../../shared/components/qb-die-svg.component';
import { QbButtonComponent } from '../../shared/components/qb-button.component';
import { QbIconComponent } from '../../shared/components/qb-icon.component';

interface DmPeer {
  userId: number;
  displayName: string;
  isGm?: boolean;
}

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
    QbIconComponent,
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
          @if (socket.chatLocked()) {
            <span class="px-2 py-1 rounded qb-caption d-inline-flex align-items-center gap-1" style="background: var(--qb-surface-2); border: 1px solid var(--qb-amber); color: var(--qb-amber);">
              <qb-icon name="lock" [size]="13" /> Chat locked
            </span>
          }
        </div>

        <div class="d-flex flex-wrap align-items-center gap-2">
          @if (isOwner()) {
            <qb-button variant="secondary" (clicked)="toggleLockChat()">
              <qb-icon [name]="socket.chatLocked() ? 'unlock' : 'lock'" [size]="15" />
              {{ socket.chatLocked() ? 'Unlock chat' : 'Lock chat' }}
            </qb-button>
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

      <!-- Main Scene Visualizer + Chat -->
      <div class="flex-grow-1 row g-0">
        <!-- SCENE VISUALIZER STAGE -->
        <section
          class="col-lg-8 p-4 d-flex flex-column justify-content-between border-end"
          style="border-color: var(--qb-line) !important;"
          [class.d-none]="mobilePanel() !== 'scene'"
          [class.d-lg-flex]="true"
          aria-label="Scene visualizer stage"
        >
          <div>
            @if (socket.activeScene(); as scene) {
              <!-- Visualizer Header Bar -->
              <div class="d-flex flex-wrap justify-content-between align-items-start gap-3 mb-3">
                <div>
                  <div class="d-flex flex-wrap align-items-center gap-2 mb-1">
                    <span class="qb-caption qb-mono px-2 py-1 rounded" style="background: var(--qb-surface-2); border: 1px solid var(--qb-line); color: var(--qb-amber);">
                      SCENE {{ scene.position || 1 }}
                    </span>
                    @if (scene.location_text) {
                      <span class="qb-caption px-2 py-1 rounded" style="background: var(--qb-surface-2); border: 1px solid var(--qb-line); color: var(--qb-cyan);">
                        {{ scene.location_text }}
                      </span>
                    }
                    @if (scene.environment_text) {
                      <span class="qb-caption px-2 py-1 rounded" style="background: var(--qb-surface-2); border: 1px solid var(--qb-line); color: var(--qb-text-muted);">
                        {{ scene.environment_text }}
                      </span>
                    }
                  </div>
                  <h1 class="qb-h1 mb-0">{{ scene.title }}</h1>
                </div>

                @if (isOwner()) {
                  <div class="d-flex flex-wrap align-items-center gap-2">
                    <label class="qb-btn qb-btn-secondary qb-small mb-0" style="min-height: 38px; cursor: pointer;">
                      <qb-icon name="image" [size]="15" />
                      {{ uploadingSceneArt() ? 'Uploading...' : 'Scene art' }}
                      <input type="file" accept="image/*" hidden (change)="uploadSceneVisual(scene.id, $event)" />
                    </label>
                    @if (gmScenes().length > 0) {
                      <select class="qb-input" style="max-width: 220px; min-height: 38px;" (change)="onPublishScene($event)">
                        <option value="">Switch scene...</option>
                        @for (sc of gmScenes(); track sc.id) {
                          <option [value]="sc.id" [selected]="sc.id === scene.id">{{ sc.title }}</option>
                        }
                      </select>
                    }
                  </div>
                }
              </div>

              <!-- Scene Visualizer Canvas -->
              @if (scene.image_url) {
                <div class="position-relative mb-3 qb-cover-16x9" style="max-height: 340px;">
                  <img [src]="api.resolveAssetUrl(scene.image_url)" [alt]="scene.title" />
                  <button
                    type="button"
                    class="qb-btn qb-btn-secondary position-absolute bottom-0 end-0 m-2 qb-caption"
                    style="min-height: 32px;"
                    (click)="sceneLightbox.set(true)"
                  >
                    Expand visual
                  </button>
                </div>
              } @else {
                <div
                  class="p-4 rounded mb-3 d-flex flex-wrap align-items-center justify-content-between gap-3"
                  style="background: var(--qb-surface-1); border: 1px dashed var(--qb-line);"
                >
                  <div>
                    <div class="qb-caption text-uppercase qb-mono mb-1" style="color: var(--qb-text-faint);">
                      Theatre-of-the-Mind Stage
                    </div>
                    <div class="qb-small" style="color: var(--qb-text-muted);">
                      {{ scene.location_text || 'Uncharted Location' }}
                      {{ scene.environment_text ? ' · ' + scene.environment_text : '' }}
                    </div>
                  </div>
                  @if (isOwner()) {
                    <label class="qb-btn qb-btn-secondary qb-small mb-0" style="min-height: 36px; cursor: pointer;">
                      <qb-icon name="image" [size]="15" />
                      Upload scene image
                      <input type="file" accept="image/*" hidden (change)="uploadSceneVisual(scene.id, $event)" />
                    </label>
                  }
                </div>
              }

              <!-- GM Narration Box -->
              <div class="p-4 rounded mb-3" style="background: var(--qb-surface-1); border: 1px solid var(--qb-line); border-left: 4px solid var(--qb-violet);">
                <div class="qb-caption text-uppercase qb-mono mb-1" style="color: var(--qb-violet);">Scene Narration</div>
                <p class="qb-narration mb-0">{{ scene.description || 'No narration written for this scene.' }}</p>
              </div>

              <!-- Active NPCs in Scene Visualizer -->
              @if (npcs().length > 0) {
                <div>
                  <div class="qb-caption text-uppercase qb-mono mb-2" style="color: var(--qb-text-muted);">
                    NPCs Present ({{ npcs().length }})
                  </div>
                  <div class="row g-2">
                    @for (npc of npcs(); track npc.id) {
                      <div class="col-md-6">
                        <div class="p-3 rounded d-flex justify-content-between align-items-start gap-2" style="background: var(--qb-surface-1); border: 1px solid var(--qb-line);">
                          <div>
                            <div class="fw-semibold qb-small">{{ npc.name }}</div>
                            @if (npc.summary) {
                              <div class="qb-caption mt-1" style="color: var(--qb-text-muted);">{{ npc.summary }}</div>
                            }
                          </div>
                          <qb-button variant="secondary" (clicked)="rollNpcCheck(npc.name)">
                            <qb-icon name="dices" [size]="14" /> Check
                          </qb-button>
                        </div>
                      </div>
                    }
                  </div>
                </div>
              }
            } @else {
              <div class="qb-panel text-center py-5">
                <h2 class="qb-h2 mb-2">Waiting for the Game Master’s scene</h2>
                <p class="qb-small mb-3" style="color: var(--qb-text-muted);">
                  The scene visualizer updates live as soon as the GM publishes a scene.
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

          <!-- Party Strip + Moderation -->
          <div class="mt-4 pt-3 d-flex flex-wrap align-items-center gap-2 border-top" style="border-color: var(--qb-line) !important;">
            <span class="qb-caption me-1" style="color: var(--qb-text-muted);">Party online:</span>
            @for (p of socket.participants(); track p.userId) {
              <div
                class="px-2 py-1 rounded qb-caption d-inline-flex align-items-center gap-2"
                style="background: var(--qb-surface-2); border: 1px solid var(--qb-line);"
                [style.border-color]="p.isOwner ? 'var(--qb-violet)' : p.muted ? 'var(--qb-amber)' : 'var(--qb-line)'"
              >
                <span class="rounded-circle d-inline-block" style="width: 7px; height: 7px; background: var(--qb-success);"></span>
                <span>{{ p.displayName }}</span>
                @if (p.isOwner) {
                  <span style="color: var(--qb-violet);">(GM)</span>
                }
                @if (p.muted) {
                  <span style="color: var(--qb-amber);">(Muted)</span>
                }
                @if (p.userId !== currentUserId()) {
                  <button
                    type="button"
                    class="btn btn-link p-0 qb-caption text-decoration-none"
                    style="color: var(--qb-cyan);"
                    title="Send private DM"
                    (click)="openDmWith(p.userId)"
                  >
                    DM
                  </button>
                }
                @if (isOwner() && !p.isOwner) {
                  <button
                    type="button"
                    class="btn btn-link p-0 qb-caption text-decoration-none"
                    [style.color]="p.muted ? 'var(--qb-success)' : 'var(--qb-amber)'"
                    [title]="p.muted ? 'Unmute player' : 'Mute player'"
                    (click)="toggleMute(p)"
                  >
                    <qb-icon name="volume-x" [size]="13" />
                  </button>
                  <button
                    type="button"
                    class="btn btn-link p-0 qb-caption text-decoration-none"
                    style="color: var(--qb-danger);"
                    title="Kick from session room"
                    (click)="kickUser(p)"
                  >
                    <qb-icon name="user-x" [size]="13" />
                  </button>
                }
              </div>
            }
          </div>
        </section>

        <!-- CHAT + PRIVATE DMs + ROLL LOG -->
        <aside
          class="col-lg-4 d-flex flex-column"
          style="background: var(--qb-surface-1); max-height: calc(100vh - 126px);"
          [class.d-none]="mobilePanel() !== 'chat'"
          [class.d-lg-flex]="true"
        >
          <!-- Channel Switcher -->
          <div class="p-2 d-flex gap-1 border-bottom" style="border-color: var(--qb-line) !important;">
            <button
              type="button"
              class="qb-btn flex-grow-1 py-1 px-2 qb-caption"
              style="min-height: 36px;"
              [class.qb-btn-primary]="chatChannel() === 'ic'"
              [class.qb-btn-secondary]="chatChannel() !== 'ic'"
              (click)="switchChannel('ic')"
            >
              In-character
            </button>
            <button
              type="button"
              class="qb-btn flex-grow-1 py-1 px-2 qb-caption"
              style="min-height: 36px;"
              [class.qb-btn-primary]="chatChannel() === 'ooc'"
              [class.qb-btn-secondary]="chatChannel() !== 'ooc'"
              (click)="switchChannel('ooc')"
            >
              OOC
            </button>
            <button
              type="button"
              class="qb-btn flex-grow-1 py-1 px-2 qb-caption"
              style="min-height: 36px;"
              [class.qb-btn-primary]="chatChannel() === 'dm'"
              [class.qb-btn-secondary]="chatChannel() !== 'dm'"
              (click)="switchChannel('dm')"
            >
              Private DMs
              @if (unreadDms() > 0) {
                <span class="ms-1 px-1 rounded" style="background: var(--qb-amber); color: var(--qb-night);">{{ unreadDms() }}</span>
              }
            </button>
          </div>

          <!-- Private DM Recipient Picker -->
          @if (chatChannel() === 'dm') {
            <div class="p-2 border-bottom d-flex align-items-center gap-2" style="background: var(--qb-surface-2); border-color: var(--qb-line) !important;">
              <label class="qb-caption mb-0 text-nowrap" style="color: var(--qb-cyan);" for="dm-peer">DM To:</label>
              <select
                id="dm-peer"
                class="qb-input qb-small py-1"
                style="min-height: 34px;"
                [ngModel]="selectedDmPeerId()"
                (ngModelChange)="selectedDmPeerId.set(+$event)"
              >
                <option [value]="0">Select participant...</option>
                @for (peer of dmPeers(); track peer.userId) {
                  <option [value]="peer.userId">{{ peer.displayName }}{{ peer.isGm ? ' (GM)' : '' }}</option>
                }
              </select>
            </div>
          }

          <!-- Message Feed -->
          <div class="flex-grow-1 overflow-auto p-3 d-flex flex-column gap-2" role="log" aria-live="polite">
            @if (chatChannel() === 'dm' && filteredChat().length === 0) {
              <div class="p-3 rounded text-center qb-small" style="background: var(--qb-surface-2); color: var(--qb-text-muted);">
                Private person-to-person DMs are visible only to you and the recipient.
              </div>
            }

            @for (msg of filteredChat(); track msg.id) {
              <div
                class="p-2 rounded"
                [style.background]="msg.channel === 'ic' || msg.channel === 'gm_whisper' ? 'var(--qb-surface-2)' : 'transparent'"
                [style.border-left]="msg.channel === 'gm_whisper' ? '3px solid var(--qb-cyan)' : 'none'"
              >
                <div class="d-flex justify-content-between align-items-center mb-1">
                  <span
                    class="qb-caption fw-semibold"
                    [style.color]="msg.channel === 'gm_whisper' ? 'var(--qb-cyan)' : msg.channel === 'ic' ? 'var(--qb-flamingo)' : 'var(--qb-amber)'"
                  >
                    @if (msg.channel === 'gm_whisper') {
                      {{ dmHeaderLabel(msg) }}
                    } @else {
                      {{ msg.channel === 'ic' && msg.character_name ? msg.character_name : (msg.display_name || msg.username) }}
                    }
                  </span>
                  <div class="d-flex align-items-center gap-2">
                    <span class="qb-caption" style="color: var(--qb-text-faint);">
                      {{ msg.created_at | date: 'shortTime' }}
                    </span>
                    @if (isOwner() && !msg.is_removed && msg.channel !== 'gm_whisper') {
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
                        @if (r.label) {
                          <span class="ms-1" style="color: var(--qb-cyan);">({{ r.label }})</span>
                        }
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

          @if (isSelfMuted() && !isOwner()) {
            <div class="px-3 py-2 qb-caption border-top" style="background: var(--qb-surface-2); border-color: var(--qb-amber) !important; color: var(--qb-amber);">
              You are muted by the Game Master.
            </div>
          } @else if (socket.chatLocked() && !isOwner() && chatChannel() !== 'dm') {
            <div class="px-3 py-2 qb-caption border-top" style="background: var(--qb-surface-2); border-color: var(--qb-amber) !important; color: var(--qb-amber);">
              Public chat is locked by the Game Master (Private DMs remain open).
            </div>
          }

          <form class="p-2 border-top d-flex gap-2" style="border-color: var(--qb-line) !important;" (ngSubmit)="sendChat()">
            <input
              type="text"
              class="qb-input"
              [(ngModel)]="chatText"
              name="chatText"
              [placeholder]="chatInputPlaceholder()"
              [disabled]="isChatInputDisabled()"
              maxlength="2000"
            />
            <qb-button type="submit" variant="primary" [disabled]="isChatInputDisabled()">Send</qb-button>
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

      <!-- LIGHTBOX MODAL FOR SCENE ART -->
      @if (sceneLightbox() && socket.activeScene()?.image_url) {
        <div
          class="position-fixed top-0 start-0 w-100 h-100 d-flex align-items-center justify-content-center p-4"
          style="background: rgba(5, 7, 11, 0.92); z-index: 1080;"
          role="dialog"
          aria-modal="true"
          (click)="sceneLightbox.set(false)"
        >
          <div class="position-relative" style="max-width: 1100px; width: 100%;" (click)="$event.stopPropagation()">
            <div class="d-flex justify-content-between align-items-center mb-2">
              <strong class="qb-h3">{{ socket.activeScene()?.title }}</strong>
              <qb-button variant="secondary" (clicked)="sceneLightbox.set(false)">Close</qb-button>
            </div>
            <img
              [src]="api.resolveAssetUrl(socket.activeScene()?.image_url)"
              [alt]="socket.activeScene()?.title"
              class="w-100 rounded"
              style="max-height: 80vh; object-fit: contain; border: 1px solid var(--qb-line);"
            />
          </div>
        </div>
      }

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
  readonly api = inject(ApiService);
  private readonly auth = inject(AuthService);
  readonly socket = inject(SocketService);
  private readonly toast = inject(ToastService);

  readonly sessionId = signal(0);
  readonly sessionDetail = signal<GameSession | null>(null);
  readonly gmScenes = signal<Scene[]>([]);
  readonly npcs = signal<Npc[]>([]);
  readonly members = signal<CampaignMember[]>([]);
  readonly myCharacters = signal<Character[]>([]);
  readonly mobilePanel = signal<'scene' | 'chat' | 'dice' | 'sheet'>('scene');
  readonly chatChannel = signal<'ic' | 'ooc' | 'dm'>('ic');
  readonly selectedDmPeerId = signal<number>(0);
  readonly unreadDms = signal(0);
  readonly showSheet = signal(false);
  readonly sceneLightbox = signal(false);
  readonly uploadingSceneArt = signal(false);

  chatText = '';
  diceFormula = '1d20';
  gmOnlyRoll = false;
  private seenDmCount = 0;

  readonly currentUserId = computed(() => Number(this.auth.currentUser()?.id || 0));

  readonly isOwner = computed(() => {
    const uid = this.currentUserId();
    const ownerId = (this.sessionDetail() as unknown as { owner_id?: number })?.owner_id;
    return Boolean(uid && ownerId && uid === Number(ownerId));
  });

  readonly isSelfMuted = computed(() => {
    const uid = this.currentUserId();
    return this.socket.participants().some((p) => p.userId === uid && Boolean(p.muted));
  });

  readonly dmPeers = computed<DmPeer[]>(() => {
    const uid = this.currentUserId();
    const map = new Map<number, DmPeer>();
    for (const p of this.socket.participants()) {
      if (p.userId !== uid) {
        map.set(p.userId, { userId: p.userId, displayName: p.displayName, isGm: p.isOwner });
      }
    }
    for (const m of this.members()) {
      if (Number(m.user_id) !== uid && !map.has(Number(m.user_id))) {
        map.set(Number(m.user_id), { userId: Number(m.user_id), displayName: m.display_name || m.username });
      }
    }
    const owner = this.sessionDetail() as unknown as {
      owner_id?: number;
      owner_display_name?: string;
      owner_username?: string;
    } | null;
    const ownerId = owner?.owner_id;
    if (ownerId && Number(ownerId) !== uid && !map.has(Number(ownerId))) {
      map.set(Number(ownerId), {
        userId: Number(ownerId),
        displayName: owner?.owner_display_name || owner?.owner_username || 'Game Master',
        isGm: true,
      });
    }
    return Array.from(map.values());
  });

  readonly filteredChat = computed(() => {
    const ch = this.chatChannel();
    const msgs = this.socket.chatMessages();
    if (ch === 'dm') {
      const peer = this.selectedDmPeerId();
      return msgs.filter(
        (m) =>
          m.channel === 'gm_whisper' &&
          (!peer || Number(m.user_id) === peer || Number(m.recipient_id) === peer)
      );
    }
    return msgs.filter((m) => m.channel === ch || m.channel === 'system');
  });

  readonly lastRoll = computed(() => this.socket.diceRolls().at(-1) ?? null);

  constructor() {
    effect(() => {
      const kickedId = this.socket.kickedSessionId();
      if (kickedId && kickedId === this.sessionId()) {
        this.toast.error('Removed from session', 'The Game Master removed you from this room.');
        void this.router.navigateByUrl('/schedule');
      }
    });

    effect(() => {
      const dmTotal = this.socket.chatMessages().filter((m) => m.channel === 'gm_whisper').length;
      if (this.chatChannel() === 'dm') {
        this.seenDmCount = dmTotal;
        this.unreadDms.set(0);
      } else if (dmTotal > this.seenDmCount) {
        this.unreadDms.update((n) => n + (dmTotal - this.seenDmCount));
        this.seenDmCount = dmTotal;
      }
    });
  }

  async ngOnInit(): Promise<void> {
    const id = Number(this.route.snapshot.paramMap.get('sessionId'));
    this.sessionId.set(id);
    this.selectedDmPeerId.set(0);
    this.chatChannel.set('ic');
    this.unreadDms.set(0);

    const [sesRes, charRes] = await Promise.all([
      firstValueFrom(this.api.get<GameSession>(`/sessions/${id}`)),
      firstValueFrom(this.api.get<Character[]>('/me/characters')),
    ]);
    this.sessionDetail.set(sesRes.data);
    this.myCharacters.set(charRes.data);

    const cid = sesRes.data.campaign_id;
    const [npcRes, memRes] = await Promise.all([
      firstValueFrom(this.api.get<Npc[]>(`/campaigns/${cid}/npcs`)).catch(() => ({ data: [] as Npc[] })),
      firstValueFrom(this.api.get<CampaignMember[]>(`/campaigns/${cid}/members`)).catch(() => ({ data: [] as CampaignMember[] })),
    ]);
    this.npcs.set(npcRes.data);
    this.members.set(memRes.data);

    if (sesRes.data.isOwner) {
      const scRes = await firstValueFrom(this.api.get<Scene[]>(`/campaigns/${cid}/scenes`));
      this.gmScenes.set(scRes.data);
    }

    await this.socket.joinRoom(id).catch((err) => {
      this.toast.error('Could not join room', err.message);
    });
    this.seenDmCount = this.socket.chatMessages().filter((m) => m.channel === 'gm_whisper').length;
  }

  ngOnDestroy(): void {
    void this.socket.leaveRoom();
  }

  switchChannel(ch: 'ic' | 'ooc' | 'dm'): void {
    this.chatChannel.set(ch);
    if (ch === 'dm') {
      this.unreadDms.set(0);
      this.seenDmCount = this.socket.chatMessages().filter((m) => m.channel === 'gm_whisper').length;
      if (!this.selectedDmPeerId() && this.dmPeers().length > 0) {
        this.selectedDmPeerId.set(this.dmPeers()[0].userId);
      }
    }
  }

  openDmWith(userId: number): void {
    this.selectedDmPeerId.set(userId);
    this.switchChannel('dm');
    this.mobilePanel.set('chat');
  }

  dmHeaderLabel(msg: { user_id: number; display_name: string; username: string; recipient_display_name?: string | null; recipient_username?: string | null }): string {
    if (Number(msg.user_id) === this.currentUserId()) {
      return `DM to ${msg.recipient_display_name || msg.recipient_username || 'Player'}`;
    }
    return `DM from ${msg.display_name || msg.username}`;
  }

  isChatInputDisabled(): boolean {
    if (this.isOwner()) return false;
    if (this.isSelfMuted()) return true;
    return this.socket.chatLocked() && this.chatChannel() !== 'dm';
  }

  chatInputPlaceholder(): string {
    const ch = this.chatChannel();
    if (ch === 'dm') return 'Send private person-to-person DM...';
    if (ch === 'ic') return 'Speak in character...';
    return 'Out-of-character chat...';
  }

  async sendChat(): Promise<void> {
    const body = this.chatText.trim();
    if (!body) return;
    if (this.chatChannel() === 'dm') {
      const peerId = this.selectedDmPeerId();
      if (!peerId) {
        this.toast.error('Select a recipient', 'Choose who should receive this private DM.');
        return;
      }
      this.chatText = '';
      try {
        await this.socket.sendDirectMessage(peerId, body);
      } catch (err) {
        this.toast.error('DM failed', (err as Error).message);
      }
      return;
    }

    this.chatText = '';
    try {
      await this.socket.sendChat(this.chatChannel() as 'ic' | 'ooc', body);
    } catch (err) {
      this.toast.error('Message blocked', (err as Error).message);
    }
  }

  async removeChat(messageId: number): Promise<void> {
    await this.socket.removeChat(messageId);
  }

  async toggleLockChat(): Promise<void> {
    const next = !this.socket.chatLocked();
    await this.socket.lockChat(next);
    this.toast.info(next ? 'Chat locked' : 'Chat unlocked');
  }

  async toggleMute(p: RoomParticipant): Promise<void> {
    await this.socket.muteParticipant(p.userId, !p.muted);
    this.toast.info(p.muted ? `${p.displayName} unmuted` : `${p.displayName} muted`);
  }

  async kickUser(p: RoomParticipant): Promise<void> {
    if (!confirm(`Kick ${p.displayName} from this live session room?`)) return;
    await this.socket.kickParticipant(p.userId);
    this.toast.success(`${p.displayName} removed from room`);
  }

  async uploadSceneVisual(sceneId: number, event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    this.uploadingSceneArt.set(true);
    try {
      await firstValueFrom(this.api.upload(`/scenes/${sceneId}/image`, file));
      await this.socket.publishScene(sceneId);
      this.toast.success('Scene visualizer updated live');
    } finally {
      this.uploadingSceneArt.set(false);
      input.value = '';
    }
  }

  async rollNpcCheck(npcName: string): Promise<void> {
    await this.roll('1d20', `vs ${npcName}`);
  }

  async rollQuick(sides: number): Promise<void> {
    await this.roll(`1d${sides}`);
  }

  async rollFormula(): Promise<void> {
    await this.roll(this.diceFormula);
  }

  private async roll(formula: string, label: string | null = null): Promise<void> {
    try {
      await this.socket.rollDice(
        formula,
        label,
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
