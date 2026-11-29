import { Component, OnInit, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { ApiService } from '../../core/services/api.service';
import { Campaign } from '../../core/models/api.models';
import { QbPanelComponent } from '../../shared/components/qb-panel.component';
import { QbButtonComponent } from '../../shared/components/qb-button.component';

interface CampaignReport {
  campaign: { title: string; system_name: string; genre_name: string; status: string };
  questSummary: Array<{ status: string; count: number }>;
  attendance: Array<{ display_name: string; username: string; present_count: number; late_count: number; absent_count: number }>;
  sessionStats: { total_sessions: number; ended_sessions: number };
}

@Component({
  selector: 'app-gm-reports-page',
  standalone: true,
  imports: [QbPanelComponent, QbButtonComponent],
  template: `
    <div class="d-flex flex-wrap justify-content-between align-items-center gap-3 mb-4">
      <h1 class="qb-h1 mb-0">Campaign Reports &amp; Exports</h1>
      <select class="qb-input" style="max-width: 280px;" [value]="campaignId()" (change)="onCampaignChange($event)">
        @for (c of campaigns(); track c.id) {
          <option [value]="c.id">{{ c.title }}</option>
        }
      </select>
    </div>

    @if (report(); as r) {
      <div class="d-flex gap-2 mb-4">
        <qb-button variant="gm" (clicked)="download('pdf')">Export PDF</qb-button>
        <qb-button variant="secondary" (clicked)="download('csv')">Export CSV</qb-button>
      </div>

      <div class="row g-4">
        <div class="col-md-6">
          <qb-panel title="Quest breakdown">
            @for (q of r.questSummary; track q.status) {
              <div class="d-flex justify-content-between py-2 border-bottom" style="border-color: var(--qb-line) !important;">
                <span>{{ q.status }}</span>
                <span class="qb-mono">{{ q.count }}</span>
              </div>
            }
          </qb-panel>
        </div>

        <div class="col-md-6">
          <qb-panel title="Attendance summary">
            @for (a of r.attendance; track a.username) {
              <div class="d-flex justify-content-between py-2 border-bottom qb-small" style="border-color: var(--qb-line) !important;">
                <span>{{ a.display_name }}</span>
                <span class="qb-mono" style="color: var(--qb-text-muted);">
                  P:{{ a.present_count }} L:{{ a.late_count }} A:{{ a.absent_count }}
                </span>
              </div>
            }
          </qb-panel>
        </div>
      </div>
    }
  `,
})
export class GmReportsPage implements OnInit {
  private readonly api = inject(ApiService);
  readonly campaigns = signal<Campaign[]>([]);
  readonly campaignId = signal(0);
  readonly report = signal<CampaignReport | null>(null);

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
    const res = await firstValueFrom(this.api.get<CampaignReport>(`/gm/reports/campaigns/${cid}`));
    this.report.set(res.data);
  }

  async download(type: 'pdf' | 'csv'): Promise<void> {
    const cid = this.campaignId();
    const blob = await firstValueFrom(
      this.api.downloadBlob(`/gm/reports/campaigns/${cid}/export?type=${type}`)
    );
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `campaign-${cid}-report.${type}`;
    a.click();
    URL.revokeObjectURL(url);
  }
}
