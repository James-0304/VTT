import { Component, OnInit, inject, signal } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { AuthService } from '../../core/services/auth.service';
import { ApiService } from '../../core/services/api.service';
import { SocketService } from '../../core/services/socket.service';
import { QbIconComponent } from './qb-icon.component';

@Component({
  selector: 'qb-navbar',
  standalone: true,
  imports: [RouterLink, RouterLinkActive, QbIconComponent],
  template: `
    @if (auth.serverWaking()) {
      <div class="px-3 py-2 text-center qb-small" style="background: var(--qb-surface-2); border-bottom: 1px solid var(--qb-amber); color: var(--qb-amber);">
        Server is waking up. Retrying requests shortly...
      </div>
    }
    <header class="border-bottom" style="background: var(--qb-surface-1); border-color: var(--qb-line) !important;">
      <nav class="qb-container d-flex flex-wrap align-items-center justify-content-between gap-3 py-2" aria-label="Primary navigation">
        <a routerLink="/" class="d-flex align-items-center gap-2 text-decoration-none">
          <img
            src="assets/logo.png"
            alt="QuestBoard logo"
            width="34"
            height="34"
            class="rounded"
            style="object-fit: contain;"
          />
          <span class="fw-bold" style="font-family: var(--qb-font-display); color: var(--qb-text); font-size: 1.05rem;">
            QuestBoard
          </span>
        </a>

        @if (auth.isAuthenticated()) {
          <div class="d-flex flex-wrap align-items-center gap-1">
            <a routerLink="/home" routerLinkActive="active-link" class="nav-pill">Home</a>
            <a routerLink="/discover" routerLinkActive="active-link" class="nav-pill">Discover</a>
            <a routerLink="/campaigns" routerLinkActive="active-link" class="nav-pill">My campaigns</a>
            <a routerLink="/characters" routerLinkActive="active-link" class="nav-pill">Characters</a>
            <a routerLink="/schedule" routerLinkActive="active-link" class="nav-pill">Schedule</a>
            <a routerLink="/gm" routerLinkActive="active-gm" class="nav-pill gm-pill">GM Studio</a>
          </div>

          <div class="d-flex align-items-center gap-2">
            <a
              routerLink="/notifications"
              class="position-relative d-inline-flex align-items-center justify-content-center rounded px-2 py-2 text-decoration-none"
              style="color: var(--qb-text); background: var(--qb-surface-2); border: 1px solid var(--qb-line);"
              aria-label="Notifications"
            >
              <qb-icon name="bell" [size]="18" />
              @if (unreadCount() > 0) {
                <span
                  class="position-absolute top-0 start-100 translate-middle badge rounded-pill"
                  style="background: var(--qb-flamingo); color: var(--qb-night); font-size: 0.7rem;"
                >
                  {{ unreadCount() }}
                  <span class="visually-hidden">unread notifications</span>
                </span>
              }
            </a>

            <a
              routerLink="/profile"
              class="d-inline-flex align-items-center gap-2 px-2 py-1 rounded text-decoration-none"
              style="color: var(--qb-text); background: var(--qb-surface-2); border: 1px solid var(--qb-line);"
            >
              <qb-icon name="user" [size]="16" />
              <span class="qb-small d-none d-sm-inline">
                {{ auth.currentUser()?.display_name || auth.currentUser()?.displayName || auth.currentUser()?.username || 'Profile' }}
              </span>
            </a>

            <button
              type="button"
              class="qb-btn qb-btn-quiet px-2"
              title="Sign out"
              aria-label="Sign out"
              (click)="auth.logout()"
            >
              <qb-icon name="log-out" [size]="18" />
            </button>
          </div>
        } @else {
          <div class="d-flex align-items-center gap-2">
            <a routerLink="/login" class="qb-btn qb-btn-secondary">Log in</a>
            <a routerLink="/register" class="qb-btn qb-btn-primary">Register</a>
          </div>
        }
      </nav>
    </header>
  `,
  styles: [
    `
      .nav-pill {
        padding: 6px 12px;
        border-radius: 6px;
        color: var(--qb-text-muted);
        text-decoration: none;
        font-size: 0.9375rem;
        font-weight: 500;
      }
      .nav-pill:hover {
        color: var(--qb-text);
        background: var(--qb-surface-2);
      }
      .active-link {
        color: var(--qb-night) !important;
        background: var(--qb-flamingo) !important;
      }
      .gm-pill {
        border: 1px solid rgb(188 111 255 / 0.4);
        color: var(--qb-violet);
      }
      .active-gm {
        color: var(--qb-night) !important;
        background: var(--qb-violet) !important;
      }
    `,
  ],
})
export class QbNavbarComponent implements OnInit {
  readonly auth = inject(AuthService);
  private readonly api = inject(ApiService);
  private readonly socket = inject(SocketService);

  readonly unreadCount = signal(0);

  async ngOnInit(): Promise<void> {
    if (!this.auth.isAuthenticated()) return;
    this.socket.connect();
    try {
      const res = await firstValueFrom(
        this.api.get<unknown[]>('/me/notifications', { unread: true, pageSize: 1 })
      );
      this.unreadCount.set(res.meta?.unreadCount ?? 0);
    } catch {
      // ignore
    }
  }
}
