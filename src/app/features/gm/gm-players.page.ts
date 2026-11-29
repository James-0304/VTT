import { Component, OnInit, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { ApiService } from '../../core/services/api.service';
import { ToastService } from '../../core/services/toast.service';
import { Application, Campaign } from '../../core/models/api.models';
import { QbPanelComponent } from '../../shared/components/qb-panel.component';
import { QbButtonComponent } from '../../shared/components/qb-button.component';
import { QbStatusChipComponent } from '../../shared/components/qb-status-chip.component';

interface CampaignCharRow {
  member_id: number;
  user_id: number;
  player_name: string;
  username: string;
  character_id: number | null;
  name: string | null;
  class_role: string | null;
  level: number | null;
  review_status: string | null;
}

@Component({
  selector: 'app-gm-players-page',
  standalone: true,
  imports: [QbPanelComponent, QbButtonComponent, QbStatusChipComponent],
  template: `
    <div class="d-flex flex-wrap justify-content-between align-items-center gap-3 mb-4">
      <h1 class="qb-h1 mb-0">Players &amp; Applications</h1>
      <select class="qb-input" style="max-width: 280px;" [value]="campaignId()" (change)="onCampaignChange($event)">
        @for (c of campaigns(); track c.id) {
          <option [value]="c.id">{{ c.title }}</option>
        }
      </select>
    </div>

    <qb-panel title="Applications" class="d-block mb-4">
      @if (applications().length === 0) {
        <p class="qb-small mb-0" style="color: var(--qb-text-muted);">No applications for this campaign yet.</p>
      } @else {
        <div class="d-flex flex-column gap-3">
          @for (app of applications(); track app.id) {
            <div class="p-3 rounded d-flex flex-wrap justify-content-between align-items-center gap-3" style="background: var(--qb-surface-2); border: 1px solid var(--qb-line);">
              <div>
                <div class="d-flex align-items-center gap-2 mb-1">
                  <strong>{{ app.display_name || app.username }}</strong>
                  <qb-status-chip [status]="app.status" />
                </div>
                <div class="qb-small" style="color: var(--qb-text-muted);">
                  {{ app.message || 'No pitch message.' }}
                  @if (app.character_name) {
                    &middot; Character: {{ app.character_name }}
                  }
                </div>
              </div>
              @if (app.status === 'pending' || app.status === 'waitlisted') {
                <div class="d-flex gap-2">
                  <qb-button variant="primary" (clicked)="approve(app.id)">Approve</qb-button>
                  <qb-button variant="danger" (clicked)="reject(app.id)">Reject</qb-button>
                </div>
              }
            </div>
          }
        </div>
      }
    </qb-panel>

    <qb-panel title="Roster &amp; Character Approvals">
      @if (roster().length === 0) {
        <p class="qb-small mb-0" style="color: var(--qb-text-muted);">No active party members yet.</p>
      } @else {
        <div class="d-flex flex-column gap-2">
          @for (m of roster(); track m.member_id) {
            <div class="p-3 rounded d-flex flex-wrap justify-content-between align-items-center gap-2" style="background: var(--qb-surface-2);">
              <div>
                <strong>{{ m.player_name }}</strong>
                <span class="qb-small ms-2" style="color: var(--qb-text-muted);">
                  {{ m.name ? m.name + ' (Lv ' + m.level + ')' : 'No character attached' }}
                </span>
              </div>
              @if (m.character_id) {
                <div class="d-flex align-items-center gap-2">
                  <qb-status-chip [status]="m.review_status || 'pending'" />
                  <qb-button variant="gm" (clicked)="reviewChar(m.character_id!, 'approved')">Approve</qb-button>
                  <qb-button variant="secondary" (clicked)="reviewChar(m.character_id!, 'revision_requested')">Request revision</qb-button>
                </div>
              }
            </div>
          }
        </div>
      }
    </qb-panel>
  `,
})
export class GmPlayersPage implements OnInit {
  private readonly api = inject(ApiService);
  private readonly toast = inject(ToastService);

  readonly campaigns = signal<Campaign[]>([]);
  readonly campaignId = signal(0);
  readonly applications = signal<Application[]>([]);
  readonly roster = signal<CampaignCharRow[]>([]);

  async ngOnInit(): Promise<void> {
    const res = await firstValueFrom(this.api.get<Campaign[]>('/me/campaigns', { role: 'owner' }));
    this.campaigns.set(res.data);
    if (res.data[0]) {
      this.campaignId.set(res.data[0].id);
      await this.load();
    }
  }

  async onCampaignChange(event: Event): Promise<void> {
    this.campaignId.set(Number((event.target as HTMLSelectElement).value));
    await this.load();
  }

  async load(): Promise<void> {
    const cid = this.campaignId();
    if (!cid) return;
    const [aRes, rRes] = await Promise.all([
      firstValueFrom(this.api.get<Application[]>(`/campaigns/${cid}/applications`)),
      firstValueFrom(this.api.get<CampaignCharRow[]>(`/campaigns/${cid}/characters`)),
    ]);
    this.applications.set(aRes.data);
    this.roster.set(rRes.data);
  }

  async approve(appId: number): Promise<void> {
    try {
      await firstValueFrom(this.api.post(`/applications/${appId}/approve`, {}));
      this.toast.success('Applicant approved');
      await this.load();
    } catch (err: unknown) {
      const e = err as { error?: { error?: { message?: string } } };
      this.toast.error('Cannot approve', e?.error?.error?.message || 'Campaign is full.');
    }
  }

  async reject(appId: number): Promise<void> {
    await firstValueFrom(this.api.post(`/applications/${appId}/reject`, {}));
    this.toast.success('Application rejected');
    await this.load();
  }

  async reviewChar(characterId: number, status: 'approved' | 'revision_requested'): Promise<void> {
    await firstValueFrom(
      this.api.post(`/campaigns/${this.campaignId()}/characters/${characterId}/review`, { status })
    );
    this.toast.success('Character reviewed');
    await this.load();
  }
}
