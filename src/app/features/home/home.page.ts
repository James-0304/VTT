import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../core/services/auth.service';
import { QbPanelComponent } from '../../shared/components/qb-panel.component';

@Component({
  selector: 'app-home-page',
  standalone: true,
  imports: [RouterLink, QbPanelComponent],
  template: `
    <section
      class="qb-home-hero position-relative py-5"
      style="background-image: url('assets/icon/bg.jpg');"
    >
      <div class="qb-home-backdrop" aria-hidden="true"></div>
      <div class="qb-container position-relative py-4" style="z-index: 1;">
        <div class="row align-items-center g-4">
          <div class="col-lg-7">
            <div class="d-flex align-items-center gap-3 mb-3">
              <img
                src="assets/logo.png"
                alt="QuestBoard"
                width="56"
                height="56"
                class="rounded"
                style="object-fit: contain; border: 1px solid var(--qb-line); background: var(--qb-surface-1); padding: 4px;"
              />
              <span class="qb-caption text-uppercase fw-semibold" style="color: var(--qb-cyan); letter-spacing: 0.08em;">
                QuestBoard Virtual Tabletop
              </span>
            </div>

            <h1 class="qb-display-xl mb-3" style="color: var(--qb-text);">
              Theatre of the mind, built for tonight’s table.
            </h1>
            <p class="qb-body-lg mb-4" style="color: var(--qb-text-muted);">
              Find campaigns matched to your RPG system and timezone, track shared party quests on a structured board, and play live with scene visuals, private player DMs, and server-verified dice.
            </p>
            <div class="d-flex flex-wrap gap-3">
              @if (auth.isAuthenticated()) {
                <a routerLink="/discover" class="qb-btn qb-btn-primary">Browse campaigns</a>
                <a routerLink="/campaigns" class="qb-btn qb-btn-secondary">My campaigns</a>
                <a routerLink="/gm" class="qb-btn qb-btn-gm">Open GM Studio</a>
              } @else {
                <a routerLink="/register" class="qb-btn qb-btn-primary">Create an account</a>
                <a routerLink="/login" class="qb-btn qb-btn-secondary">Log in</a>
              }
            </div>
          </div>

          <div class="col-lg-5">
            <div class="qb-panel-raised">
              <div class="d-flex align-items-center justify-content-between pb-2 mb-3 border-bottom" style="border-color: var(--qb-line) !important;">
                <span class="qb-caption text-uppercase qb-mono" style="color: var(--qb-text-muted);">Live Session Snapshot</span>
                <span class="qb-live-badge"><span class="qb-live-dot"></span> LIVE</span>
              </div>
              <div class="p-3 rounded mb-3" style="background: var(--qb-surface-1); border-left: 3px solid var(--qb-violet);">
                <div class="qb-caption mb-1" style="color: var(--qb-cyan);">SCENE 01 &middot; PIER 14 WAREHOUSE</div>
                <div class="fw-semibold mb-1">Dockside Ambush</div>
                <p class="qb-small mb-0" style="color: var(--qb-text-muted);">
                  Rain hammers the steel roof as Silas Vane slides a brass key across the table.
                </p>
              </div>
              <div class="d-flex justify-content-between align-items-center p-2 rounded" style="background: var(--qb-surface-1); border: 1px solid var(--qb-line);">
                <span class="qb-small" style="color: var(--qb-text-muted);">Lyra &middot; Persuasion <span class="qb-mono">1d20+4</span></span>
                <span class="qb-mono fw-bold" style="color: var(--qb-amber);">19</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>

    <section class="qb-container py-5">
      <div class="row g-4">
        <div class="col-md-4">
          <qb-panel title="Campaign discovery">
            <p class="qb-small mb-0" style="color: var(--qb-text-muted);">
              Filter open tables by RPG system, genre, difficulty, and open seats—then apply with your character sheet in one step.
            </p>
          </qb-panel>
        </div>
        <div class="col-md-4">
          <qb-panel title="Shared Quest Board">
            <p class="qb-small mb-0" style="color: var(--qb-text-muted);">
              Every campaign gets a visible board of Available, Active, Completed, and Failed quests with ordered objectives and typed rewards.
            </p>
          </qb-panel>
        </div>
        <div class="col-md-4">
          <qb-panel title="Text-first game room">
            <p class="qb-small mb-0" style="color: var(--qb-text-muted);">
              Scene visualizer and GM narration take centre stage alongside IC/OOC chat, person-to-person DMs, and a server-rolled dice tray.
            </p>
          </qb-panel>
        </div>
      </div>
    </section>
  `,
  styles: [
    `
      .qb-home-hero {
        background-color: var(--qb-night);
        background-size: cover;
        background-position: center;
        border-bottom: 1px solid var(--qb-line);
      }
      .qb-home-backdrop {
        position: absolute;
        inset: 0;
        background-color: rgba(11, 14, 20, 0.86);
        pointer-events: none;
      }
    `,
  ],
})
export class HomePage {
  readonly auth = inject(AuthService);
}
