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
      class="qb-home-hero py-5"
      style="background-image: linear-gradient(180deg, rgba(8, 15, 43, 0.72) 0%, rgba(8, 15, 43, 0.88) 70%, #080F2B 100%), url('assets/icon/bg.jpg');"
    >
      <div class="qb-container py-4">
        <div class="row align-items-center g-4">
          <div class="col-lg-8">
            <div class="d-flex align-items-center gap-3 mb-3">
              <img
                src="assets/logo.png"
                alt="QuestBoard"
                width="64"
                height="64"
                class="rounded"
                style="object-fit: contain; border: 1px solid var(--qb-line); background: rgba(14, 23, 56, 0.85); padding: 4px;"
              />
              <span class="qb-h3" style="color: var(--qb-cyan);">QuestBoard</span>
            </div>

            <h1 class="qb-display-xl mb-3" style="color: var(--qb-text);">
              Theatre of the mind, lit for tonight’s session.
            </h1>
            <p class="qb-body-lg mb-4" style="color: var(--qb-text);">
              Find campaigns that match your system and schedule, track shared party quests on the Quest Board, and play live with scene narration, two-channel chat, and server-verified dice.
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

          <div class="col-lg-4 d-none d-lg-flex justify-content-center">
            <div class="qb-striped-sun" aria-hidden="true"></div>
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
              GM scene narration takes centre stage alongside In-character and Out-of-character chat and a server-rolled dice tray.
            </p>
          </qb-panel>
        </div>
      </div>
    </section>
  `,
  styles: [
    `
      .qb-home-hero {
        background-size: cover;
        background-position: center;
        background-repeat: no-repeat;
        border-bottom: 1px solid var(--qb-line);
      }
    `,
  ],
})
export class HomePage {
  readonly auth = inject(AuthService);
}
