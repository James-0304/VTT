import { Component, OnInit, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { ApiService } from '../../core/services/api.service';
import { ToastService } from '../../core/services/toast.service';
import { Application, Campaign, Invitation } from '../../core/models/api.models';
import { QbPanelComponent } from '../../shared/components/qb-panel.component';
import { QbStatusChipComponent } from '../../shared/components/qb-status-chip.component';
import { QbButtonComponent } from '../../shared/components/qb-button.component';
import { QbEmptyStateComponent } from '../../shared/components/qb-empty-state.component';

@Component({
  selector: 'app-my-campaigns-page',
  standalone: true,
  imports: [RouterLink, QbPanelComponent, QbStatusChipComponent, QbButtonComponent, QbEmptyStateComponent],
  template: `
    <div class="qb-container py-4">
      <div class="d-flex flex-wrap align-items-center justify-content-between gap-3 mb-4">
        <h1 class="qb-h1 mb-0">My campaigns</h1>
        <a routerLink="/discover" class="qb-btn qb-btn-primary">Discover campaigns</a>
      </div>

      @if (invitations().length > 0) {
        <qb-panel title="Pending invitations" class="d-block mb-4">
          <div class="d-flex flex-column gap-2">
            @for (inv of invitations(); track inv.id) {
              <div class="p-3 rounded d-flex flex-wrap align-items-center justify-content-between gap-3" style="background: var(--qb-surface-2); border: 1px solid var(--qb-line);">
                <div>
                  <div class="fw-semibold">{{ inv.campaign_title }}</div>
                  <div class="qb-caption" style="color: var(--qb-text-muted);">
                    Invited by {{ inv.invited_by_name }} &middot; {{ inv.system_name }}
                  </div>
                </div>
                <div class="d-flex gap-2">
                  <qb-button variant="primary" (clicked)="respondInvite(inv.id, true)">Accept</qb-button>
                  <qb-button variant="secondary" (clicked)="respondInvite(inv.id, false)">Decline</qb-button>
                </div>
              </div>
            }
          </div>
        </qb-panel>
      }

      @if (loading()) {
        <div class="qb-panel">Loading your campaigns...</div>
      } @else if (campaigns().length === 0) {
        <qb-empty-state
          title="No active campaigns"
          message="Browse open campaigns and apply with one of your characters to join a table."
          actionLabel="Browse campaigns"
          (action)="goDiscover()"
        />
      } @else {
        <div class="row g-4 mb-4">
          @for (c of campaigns(); track c.id) {
            <div class="col-md-6">
              <qb-panel>
                <div class="d-flex justify-content-between align-items-start gap-2 mb-2">
                  <div>
                    <h2 class="qb-h3 mb-1">{{ c.title }}</h2>
                    <div class="qb-caption" style="color: var(--qb-cyan);">
                      {{ c.system_name }} &middot; Role: {{ c.my_role }}
                    </div>
                  </div>
                  <qb-status-chip [status]="c.status" />
                </div>
                <p class="qb-small mb-3" style="color: var(--qb-text-muted);">
                  {{ c.description || 'No description.' }}
                </p>
                <div class="d-flex flex-wrap gap-2">
                  <a [routerLink]="['/campaigns', c.id, 'quests']" class="qb-btn qb-btn-primary py-1 px-3" style="min-height: 36px;">
                    Quest Board
                  </a>
                  <a [routerLink]="['/discover', c.id]" class="qb-btn qb-btn-secondary py-1 px-3" style="min-height: 36px;">
                    Details
                  </a>
                </div>
              </qb-panel>
            </div>
          }
        </div>
      }

      @if (applications().length > 0) {
        <qb-panel title="My applications">
          <div class="table-responsive">
            <table class="table align-middle mb-0">
              <thead>
                <tr class="qb-small" style="color: var(--qb-text-muted);">
                  <th>Campaign</th>
                  <th>Character</th>
                  <th>Status</th>
                  <th class="text-end">Action</th>
                </tr>
              </thead>
              <tbody>
                @for (app of applications(); track app.id) {
                  <tr>
                    <td>{{ app.campaign_title }}</td>
                    <td>{{ app.character_name || '—' }}</td>
                    <td><qb-status-chip [status]="app.status" /></td>
                    <td class="text-end">
                      @if (app.status === 'pending' || app.status === 'waitlisted') {
                        <qb-button variant="danger" (clicked)="cancelApp(app.id)">Cancel</qb-button>
                      }
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        </qb-panel>
      }
    </div>
  `,
})
export class MyCampaignsPage implements OnInit {
  private readonly api = inject(ApiService);
  private readonly toast = inject(ToastService);

  readonly campaigns = signal<Campaign[]>([]);
  readonly applications = signal<Application[]>([]);
  readonly invitations = signal<Invitation[]>([]);
  readonly loading = signal(true);

  async ngOnInit(): Promise<void> {
    await this.load();
  }

  async load(): Promise<void> {
    this.loading.set(true);
    try {
      const [cRes, aRes, iRes] = await Promise.all([
        firstValueFrom(this.api.get<Campaign[]>('/me/campaigns')),
        firstValueFrom(this.api.get<Application[]>('/me/applications')),
        firstValueFrom(this.api.get<Invitation[]>('/me/invitations')),
      ]);
      this.campaigns.set(cRes.data);
      this.applications.set(aRes.data);
      this.invitations.set(iRes.data.filter((i) => i.status === 'pending'));
    } finally {
      this.loading.set(false);
    }
  }

  goDiscover(): void {
    window.location.href = '/discover';
  }

  async respondInvite(id: number, accept: boolean): Promise<void> {
    await firstValueFrom(this.api.post(`/invitations/${id}/${accept ? 'accept' : 'decline'}`));
    this.toast.success(accept ? 'Invitation accepted' : 'Invitation declined');
    await this.load();
  }

  async cancelApp(id: number): Promise<void> {
    await firstValueFrom(this.api.delete(`/applications/${id}`));
    this.toast.success('Application cancelled');
    await this.load();
  }
}
