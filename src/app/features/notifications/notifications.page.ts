import { Component, OnInit, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { ApiService } from '../../core/services/api.service';
import { ToastService } from '../../core/services/toast.service';
import { NotificationItem } from '../../core/models/api.models';
import { QbPanelComponent } from '../../shared/components/qb-panel.component';
import { QbButtonComponent } from '../../shared/components/qb-button.component';
import { QbEmptyStateComponent } from '../../shared/components/qb-empty-state.component';

@Component({
  selector: 'app-notifications-page',
  standalone: true,
  imports: [DatePipe, RouterLink, QbPanelComponent, QbButtonComponent, QbEmptyStateComponent],
  template: `
    <div class="qb-container py-4" style="max-width: 800px;">
      <div class="d-flex justify-content-between align-items-center mb-4">
        <h1 class="qb-h1 mb-0">Notifications</h1>
        <qb-button variant="secondary" (clicked)="markAllRead()">Mark all read</qb-button>
      </div>

      @if (items().length === 0 && !loading()) {
        <qb-empty-state
          title="All caught up"
          message="Notifications about applications, quests, and upcoming sessions appear here."
        />
      } @else {
        <div class="d-flex flex-column gap-2">
          @for (n of items(); track n.id) {
            <qb-panel>
              <div class="d-flex justify-content-between align-items-start gap-3">
                <div>
                  <div class="d-flex align-items-center gap-2">
                    @if (!n.read_at) {
                      <span class="rounded-circle d-inline-block" style="width: 8px; height: 8px; background: var(--qb-flamingo);"></span>
                    }
                    <strong>{{ n.title }}</strong>
                  </div>
                  @if (n.body) {
                    <p class="qb-small mb-1 mt-1" style="color: var(--qb-text-muted);">{{ n.body }}</p>
                  }
                  <div class="qb-caption" style="color: var(--qb-text-faint);">
                    {{ (n.created_at || n.createdAt) | date: 'short' }}
                  </div>
                </div>
                <div class="d-flex gap-2">
                  @if (n.link_path || n.linkPath) {
                    <a [routerLink]="n.link_path || n.linkPath" class="qb-btn qb-btn-secondary py-1 px-2" style="min-height: 32px;">Open</a>
                  }
                  @if (!n.read_at) {
                    <qb-button variant="quiet" (clicked)="markRead(n.id)">Mark read</qb-button>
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
export class NotificationsPage implements OnInit {
  private readonly api = inject(ApiService);
  private readonly toast = inject(ToastService);

  readonly items = signal<NotificationItem[]>([]);
  readonly loading = signal(true);

  async ngOnInit(): Promise<void> {
    await this.load();
  }

  async load(): Promise<void> {
    this.loading.set(true);
    try {
      const res = await firstValueFrom(this.api.get<NotificationItem[]>('/me/notifications'));
      this.items.set(res.data);
    } finally {
      this.loading.set(false);
    }
  }

  async markRead(id: number): Promise<void> {
    await firstValueFrom(this.api.patch(`/me/notifications/${id}/read`));
    this.items.update((list) =>
      list.map((n) => (n.id === id ? { ...n, read_at: new Date().toISOString() } : n))
    );
  }

  async markAllRead(): Promise<void> {
    await firstValueFrom(this.api.post('/me/notifications/read-all'));
    this.toast.success('All notifications marked read');
    await this.load();
  }
}
