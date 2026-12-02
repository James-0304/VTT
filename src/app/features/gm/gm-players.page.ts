import { Component, OnInit, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { ApiService } from '../../core/services/api.service';
import { ToastService } from '../../core/services/toast.service';
import { Application, Campaign, CampaignMember } from '../../core/models/api.models';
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
      <h1 class="qb-h1 mb-0">Players &amp; Moderation</h1>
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

    <qb-panel title="Active Roster &amp; Member Moderation" class="d-block mb-4">
      @if (members().length === 0) {
        <p class="qb-small mb-0" style="color: var(--qb-text-muted);">No active campaign members yet.</p>
      } @else {
        <div class="d-flex flex-column gap-2">
          @for (mem of members(); track mem.id) {
            <div class="p-3 rounded d-flex flex-wrap justify-content-between align-items-center gap-2" style="background: var(--qb-surface-2); border: 1px solid var(--qb-line);">
              <div>
                <strong>{{ mem.display_name || mem.username }}</strong>
                <span class="qb-caption ms-2" style="color: var(--qb-cyan);">&#64;{{ mem.username }}</span>
                @if (mem.character_name) {
                  <span class="qb-caption ms-2" style="color: var(--qb-text-muted);">
                    &middot; {{ mem.character_name }}
                  </span>
                }
              </div>
              <div class="d-flex align-items-center gap-2">
                <select
                  class="qb-input qb-small py-1"
                  style="width: auto; min-height: 36px;"
                  [value]="mem.role"
                  aria-label="Member role"
                  (change)="changeRole(mem.user_id, $event)"
                >
                  <option value="player">Player</option>
                  <option value="co_gm">Co-GM</option>
                  <option value="spectator">Spectator</option>
                </select>
                <qb-button variant="danger" (clicked)="kickMember(mem.user_id, mem.display_name || mem.username)">
                  Kick from campaign
                </qb-button>
              </div>
            </div>
          }
        </div>
      }
    </qb-panel>

    <qb-panel title="Character Sheet Approvals">
      @if (roster().length === 0) {
        <p class="qb-small mb-0" style="color: var(--qb-text-muted);">No active party characters to review.</p>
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
  readonly members = signal<CampaignMember[]>([]);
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
    const [appRes, charRes, memRes] = await Promise.all([
      firstValueFrom(this.api.get<Application[]>(`/campaigns/${cid}/applications`)),
      firstValueFrom(this.api.get<CampaignCharRow[]>(`/campaigns/${cid}/characters`)),
      firstValueFrom(this.api.get<CampaignMember[]>(`/campaigns/${cid}/members`)),
    ]);
    this.applications.set(appRes.data);
    this.roster.set(charRes.data);
    this.members.set(memRes.data);
  }

  async approve(appId: number): Promise<void> {
    await firstValueFrom(this.api.post(`/applications/${appId}/approve`));
    this.toast.success('Application approved');
    await this.load();
  }

  async reject(appId: number): Promise<void> {
    await firstValueFrom(this.api.post(`/applications/${appId}/reject`, {}));
    this.toast.info('Application rejected');
    await this.load();
  }

  async changeRole(userId: number, event: Event): Promise<void> {
    const role = (event.target as HTMLSelectElement).value;
    await firstValueFrom(this.api.patch(`/campaigns/${this.campaignId()}/members/${userId}`, { role }));
    this.toast.success('Member role updated');
    await this.load();
  }

  async kickMember(userId: number, name: string): Promise<void> {
    if (!confirm(`Remove ${name} from this campaign? They will lose access to its quests and rooms.`)) {
      return;
    }
    await firstValueFrom(this.api.delete(`/campaigns/${this.campaignId()}/members/${userId}`));
    this.toast.success(`${name} removed from campaign`);
    await this.load();
  }

  async reviewChar(charId: number, status: 'approved' | 'revision_requested'): Promise<void> {
    await firstValueFrom(
      this.api.post(`/campaigns/${this.campaignId()}/characters/${charId}/review`, { status })
    );
    this.toast.success('Character review recorded');
    await this.load();
  }
}
