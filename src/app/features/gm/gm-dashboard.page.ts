import { Component, OnInit, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { ApiService } from '../../core/services/api.service';
import { QbPanelComponent } from '../../shared/components/qb-panel.component';

interface DashboardData {
  counts: {
    total_campaigns: number;
    pending_applications: number;
    pending_character_reviews: number;
    active_quests: number;
    upcoming_sessions: number;
  };
  pendingApplications: Array<{
    id: number;
    campaign_title: string;
    display_name: string;
    username: string;
    character_name: string | null;
  }>;
  upcomingSessions: Array<{
    id: number;
    title: string;
    campaign_title: string;
    starts_at: string;
    status: string;
  }>;
}

@Component({
  selector: 'app-gm-dashboard-page',
  standalone: true,
  imports: [DatePipe, RouterLink, QbPanelComponent],
  template: `
    <h1 class="qb-h1 mb-4">GM Dashboard</h1>

    @if (data(); as d) {
      <div class="row g-3 mb-4">
        <div class="col-md-4">
          <div class="qb-panel h-100" style="border-color: var(--qb-flamingo);">
            <div class="qb-small" style="color: var(--qb-text-muted);">Pending applications</div>
            <div class="qb-display-xl qb-mono mt-1" style="color: var(--qb-flamingo);">
              {{ d.counts.pending_applications }}
            </div>
            <a routerLink="/gm/players" class="qb-small">Review applicants</a>
          </div>
        </div>
        <div class="col-6 col-md-2">
          <div class="qb-panel h-100">
            <div class="qb-caption" style="color: var(--qb-text-muted);">Campaigns</div>
            <div class="qb-h2 qb-mono mt-1">{{ d.counts.total_campaigns }}</div>
          </div>
        </div>
        <div class="col-6 col-md-2">
          <div class="qb-panel h-100">
            <div class="qb-caption" style="color: var(--qb-text-muted);">Char reviews</div>
            <div class="qb-h2 qb-mono mt-1" style="color: var(--qb-violet);">{{ d.counts.pending_character_reviews }}</div>
          </div>
        </div>
        <div class="col-6 col-md-2">
          <div class="qb-panel h-100">
            <div class="qb-caption" style="color: var(--qb-text-muted);">Active quests</div>
            <div class="qb-h2 qb-mono mt-1" style="color: var(--qb-amber);">{{ d.counts.active_quests }}</div>
          </div>
        </div>
        <div class="col-6 col-md-2">
          <div class="qb-panel h-100">
            <div class="qb-caption" style="color: var(--qb-text-muted);">Upcoming</div>
            <div class="qb-h2 qb-mono mt-1" style="color: var(--qb-cyan);">{{ d.counts.upcoming_sessions }}</div>
          </div>
        </div>
      </div>

      <div class="row g-4">
        <div class="col-md-6">
          <qb-panel title="Needs your attention">
            @if (d.pendingApplications.length === 0) {
              <p class="qb-small mb-0" style="color: var(--qb-text-muted);">No pending applications right now.</p>
            } @else {
              <div class="d-flex flex-column gap-2">
                @for (app of d.pendingApplications; track app.id) {
                  <div class="p-2 rounded d-flex justify-content-between align-items-center" style="background: var(--qb-surface-2);">
                    <div>
                      <div class="qb-small fw-semibold">{{ app.display_name || app.username }}</div>
                      <div class="qb-caption" style="color: var(--qb-text-muted);">
                        {{ app.campaign_title }} {{ app.character_name ? '· ' + app.character_name : '' }}
                      </div>
                    </div>
                    <a routerLink="/gm/players" class="qb-btn qb-btn-secondary py-1 px-2" style="min-height: 32px;">Review</a>
                  </div>
                }
              </div>
            }
          </qb-panel>
        </div>

        <div class="col-md-6">
          <qb-panel title="Upcoming sessions">
            @if (d.upcomingSessions.length === 0) {
              <p class="qb-small mb-0" style="color: var(--qb-text-muted);">No upcoming sessions scheduled.</p>
            } @else {
              <div class="d-flex flex-column gap-2">
                @for (s of d.upcomingSessions; track s.id) {
                  <div class="p-2 rounded d-flex justify-content-between align-items-center" style="background: var(--qb-surface-2);">
                    <div>
                      <div class="qb-small fw-semibold">{{ s.title }}</div>
                      <div class="qb-caption" style="color: var(--qb-text-muted);">
                        {{ s.campaign_title }} &middot; {{ s.starts_at | date: 'short' }}
                      </div>
                    </div>
                    <a [routerLink]="['/room', s.id]" class="qb-btn qb-btn-gm py-1 px-2" style="min-height: 32px;">Open room</a>
                  </div>
                }
              </div>
            }
          </qb-panel>
        </div>
      </div>
    }
  `,
})
export class GmDashboardPage implements OnInit {
  private readonly api = inject(ApiService);
  readonly data = signal<DashboardData | null>(null);

  async ngOnInit(): Promise<void> {
    const res = await firstValueFrom(this.api.get<DashboardData>('/gm/dashboard'));
    this.data.set(res.data);
  }
}
