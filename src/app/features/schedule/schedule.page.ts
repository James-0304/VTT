import { Component, OnInit, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { ApiService } from '../../core/services/api.service';
import { AuthService } from '../../core/services/auth.service';
import { ToastService } from '../../core/services/toast.service';
import { GameSession } from '../../core/models/api.models';
import { QbPanelComponent } from '../../shared/components/qb-panel.component';
import { QbStatusChipComponent } from '../../shared/components/qb-status-chip.component';
import { QbLiveDotComponent } from '../../shared/components/qb-live-dot.component';
import { QbEmptyStateComponent } from '../../shared/components/qb-empty-state.component';
import { QbButtonComponent } from '../../shared/components/qb-button.component';

@Component({
  selector: 'app-schedule-page',
  standalone: true,
  imports: [
    DatePipe,
    RouterLink,
    QbPanelComponent,
    QbStatusChipComponent,
    QbLiveDotComponent,
    QbEmptyStateComponent,
    QbButtonComponent,
  ],
  template: `
    <div class="qb-container py-4">
      <div class="d-flex flex-wrap align-items-center justify-content-between gap-3 mb-4">
        <div>
          <h1 class="qb-h1 mb-1">Schedule</h1>
          <div class="qb-small" style="color: var(--qb-text-muted);">
            Showing times in your timezone ({{ userTimeZone() }})
          </div>
        </div>
        <a routerLink="/gm/sessions" class="qb-btn qb-btn-gm">Schedule in GM Studio</a>
      </div>

      @if (loading()) {
        <div class="qb-panel">Loading schedule...</div>
      } @else if (sessions().length === 0) {
        <qb-empty-state
          title="No sessions scheduled"
          message="No sessions scheduled. Your GM will post dates here."
        />
      } @else {
        <div class="d-flex flex-column gap-3">
          @for (s of sessions(); track s.id) {
            <qb-panel>
              <div class="d-flex flex-wrap align-items-center justify-content-between gap-3">
                <div>
                  <div class="d-flex align-items-center gap-2 mb-1">
                    @if (s.status === 'live') {
                      <qb-live-dot />
                    } @else {
                      <qb-status-chip [status]="s.status" />
                    }
                    <span class="qb-caption" style="color: var(--qb-cyan);">{{ s.campaign_title }}</span>
                  </div>
                  <h2 class="qb-h3 mb-1">{{ s.title }}</h2>
                  <div class="qb-small qb-mono" style="color: var(--qb-text-muted);">
                    {{ s.starts_at | date: 'medium' }} &rarr; {{ s.ends_at | date: 'shortTime' }}
                  </div>
                </div>

                <div class="d-flex flex-wrap align-items-center gap-2">
                  @if (s.status !== 'ended' && s.status !== 'cancelled') {
                    <qb-button
                      [variant]="s.my_availability === 'yes' ? 'primary' : 'secondary'"
                      (clicked)="respond(s.id, 'yes')"
                    >
                      Confirm
                    </qb-button>
                    <qb-button
                      [variant]="s.my_availability === 'maybe' ? 'primary' : 'secondary'"
                      (clicked)="respond(s.id, 'maybe')"
                    >
                      Maybe
                    </qb-button>
                    <qb-button
                      [variant]="s.my_availability === 'no' ? 'danger' : 'secondary'"
                      (clicked)="respond(s.id, 'no')"
                    >
                      Decline
                    </qb-button>
                    <a [routerLink]="['/room', s.id]" class="qb-btn qb-btn-gm">
                      Enter game room
                    </a>
                  }
                </div>
              </div>
            </qb-panel>
          }
        </div>
      }
    </div>
  `,
})
export class SchedulePage implements OnInit {
  private readonly api = inject(ApiService);
  private readonly auth = inject(AuthService);
  private readonly toast = inject(ToastService);

  readonly sessions = signal<GameSession[]>([]);
  readonly loading = signal(true);

  userTimeZone(): string {
    return this.auth.currentUser()?.time_zone || this.auth.currentUser()?.timeZone || 'UTC';
  }

  async ngOnInit(): Promise<void> {
    await this.load();
  }

  async load(): Promise<void> {
    this.loading.set(true);
    try {
      const res = await firstValueFrom(this.api.get<GameSession[]>('/me/schedule'));
      this.sessions.set(res.data);
    } finally {
      this.loading.set(false);
    }
  }

  async respond(sessionId: number, response: 'yes' | 'maybe' | 'no'): Promise<void> {
    await firstValueFrom(this.api.put(`/sessions/${sessionId}/availability`, { response }));
    this.toast.success('Availability updated');
    this.sessions.update((list) =>
      list.map((s) => (s.id === sessionId ? { ...s, my_availability: response } : s))
    );
  }
}
