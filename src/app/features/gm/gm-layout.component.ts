import { Component } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';

@Component({
  selector: 'app-gm-layout',
  standalone: true,
  imports: [RouterLink, RouterLinkActive, RouterOutlet],
  template: `
    <div class="qb-container py-4">
      <div class="row g-4">
        <aside class="col-lg-3">
          <div class="qb-panel p-3">
            <div class="qb-small fw-semibold mb-3" style="color: var(--qb-violet);">GM Studio</div>
            <nav class="d-flex flex-lg-column flex-wrap gap-1" aria-label="GM navigation">
              <a routerLink="/gm" [routerLinkActiveOptions]="{ exact: true }" routerLinkActive="gm-active" class="gm-link">Dashboard</a>
              <a routerLink="/gm/campaigns" routerLinkActive="gm-active" class="gm-link">Campaigns</a>
              <a routerLink="/gm/quests" routerLinkActive="gm-active" class="gm-link">Quests</a>
              <a routerLink="/gm/story" routerLinkActive="gm-active" class="gm-link">Story &amp; Scenes</a>
              <a routerLink="/gm/players" routerLinkActive="gm-active" class="gm-link">Players</a>
              <a routerLink="/gm/sessions" routerLinkActive="gm-active" class="gm-link">Sessions</a>
              <a routerLink="/gm/reports" routerLinkActive="gm-active" class="gm-link">Reports</a>
            </nav>
          </div>
        </aside>
        <div class="col-lg-9">
          <router-outlet />
        </div>
      </div>
    </div>
  `,
  styles: [
    `
      .gm-link {
        padding: 8px 12px;
        border-radius: 6px;
        color: var(--qb-text-muted);
        text-decoration: none;
        font-size: 0.9375rem;
        border-left: 3px solid transparent;
      }
      .gm-link:hover {
        color: var(--qb-text);
        background: var(--qb-surface-2);
      }
      .gm-active {
        color: var(--qb-text) !important;
        background: var(--qb-surface-2);
        border-left-color: var(--qb-violet) !important;
        font-weight: 600;
      }
    `,
  ],
})
export class GmLayoutComponent {}
