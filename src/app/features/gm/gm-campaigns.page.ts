import { Component, OnInit, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { ApiService } from '../../core/services/api.service';
import { ToastService } from '../../core/services/toast.service';
import { Campaign, LookupItem } from '../../core/models/api.models';
import { QbPanelComponent } from '../../shared/components/qb-panel.component';
import { QbButtonComponent } from '../../shared/components/qb-button.component';
import { QbStatusChipComponent } from '../../shared/components/qb-status-chip.component';
import { QbIconComponent } from '../../shared/components/qb-icon.component';

@Component({
  selector: 'app-gm-campaigns-page',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink, QbPanelComponent, QbButtonComponent, QbStatusChipComponent, QbIconComponent],
  template: `
    <div class="d-flex justify-content-between align-items-center mb-4">
      <h1 class="qb-h1 mb-0">My GM Campaigns</h1>
      <qb-button variant="gm" (clicked)="showCreate.set(!showCreate())">
        {{ showCreate() ? 'Close form' : 'New campaign' }}
      </qb-button>
    </div>

    @if (showCreate()) {
      <qb-panel title="Create campaign" class="d-block mb-4">
        <form [formGroup]="form" (ngSubmit)="create()" class="row g-3">
          <div class="col-md-6">
            <label class="qb-field-label" for="gm-c-title">Title</label>
            <input id="gm-c-title" class="qb-input" formControlName="title" placeholder="Ashes of Palm Bay" />
          </div>
          <div class="col-md-3">
            <label class="qb-field-label" for="gm-c-sys">System</label>
            <select id="gm-c-sys" class="qb-input" formControlName="systemId">
              @for (s of systems(); track s.id) {
                <option [value]="s.id">{{ s.name }}</option>
              }
            </select>
          </div>
          <div class="col-md-3">
            <label class="qb-field-label" for="gm-c-genre">Genre</label>
            <select id="gm-c-genre" class="qb-input" formControlName="genreId">
              @for (g of genres(); track g.id) {
                <option [value]="g.id">{{ g.name }}</option>
              }
            </select>
          </div>
          <div class="col-md-4">
            <label class="qb-field-label" for="gm-c-diff">Difficulty</label>
            <select id="gm-c-diff" class="qb-input" formControlName="difficulty">
              <option value="beginner">Beginner</option>
              <option value="standard">Standard</option>
              <option value="hard">Hard</option>
              <option value="deadly">Deadly</option>
            </select>
          </div>
          <div class="col-md-4">
            <label class="qb-field-label" for="gm-c-max">Max players</label>
            <input id="gm-c-max" type="number" class="qb-input" formControlName="maxPlayers" />
          </div>
          <div class="col-md-4">
            <label class="qb-field-label" for="gm-c-vis">Visibility</label>
            <select id="gm-c-vis" class="qb-input" formControlName="visibility">
              <option value="public">Public</option>
              <option value="private">Private (invite only)</option>
            </select>
          </div>
          <div class="col-12">
            <label class="qb-field-label" for="gm-c-desc">Description</label>
            <textarea id="gm-c-desc" rows="3" class="qb-input" formControlName="description"></textarea>
          </div>
          <div class="col-12">
            <qb-button type="submit" variant="gm">Create draft</qb-button>
          </div>
        </form>
      </qb-panel>
    }

    <div class="d-flex flex-column gap-3">
      @for (c of campaigns(); track c.id) {
        <qb-panel>
          <div class="row g-3 align-items-center">
            <div class="col-md-3">
              @if (c.cover_url) {
                <div class="qb-cover-16x9">
                  <img [src]="api.resolveAssetUrl(c.cover_url)" [alt]="c.title" />
                </div>
              } @else {
                <div
                  class="qb-cover-16x9 d-flex align-items-center justify-content-center qb-caption"
                  style="border-style: dashed; color: var(--qb-text-faint);"
                >
                  No cover uploaded
                </div>
              }
            </div>
            <div class="col-md-9">
              <div class="d-flex flex-wrap justify-content-between align-items-start gap-3">
                <div>
                  <div class="d-flex align-items-center gap-2 mb-1">
                    <qb-status-chip [status]="c.status" />
                    <span class="qb-caption" style="color: var(--qb-cyan);">{{ c.system_name }} &middot; {{ c.genre_name }}</span>
                  </div>
                  <h2 class="qb-h3 mb-1">{{ c.title }}</h2>
                  <div class="qb-small" style="color: var(--qb-text-muted);">
                    {{ c.member_count || 0 }}/{{ c.max_players }} seats &middot; Recruitment: {{ c.recruitment_open ? 'Open' : 'Closed' }}
                  </div>
                </div>
                <div class="d-flex flex-wrap gap-2">
                  @if (c.status === 'draft') {
                    <qb-button variant="gm" (clicked)="publish(c.id)">Publish</qb-button>
                  }
                  <label class="qb-btn qb-btn-secondary py-1 px-3 mb-0" style="min-height: 36px; cursor: pointer;">
                    <qb-icon name="image" [size]="15" />
                    {{ uploadingId() === c.id ? 'Uploading...' : 'Upload cover' }}
                    <input type="file" accept="image/*" hidden (change)="uploadCover(c.id, $event)" />
                  </label>
                  <qb-button variant="secondary" (clicked)="toggleRecruitment(c)">
                    {{ c.recruitment_open ? 'Close recruitment' : 'Open recruitment' }}
                  </qb-button>
                  <a [routerLink]="['/campaigns', c.id, 'quests']" class="qb-btn qb-btn-primary py-1 px-3" style="min-height: 36px;">
                    Quest Board
                  </a>
                  <qb-button variant="danger" (clicked)="deleteCampaign(c.id, c.title)">Delete</qb-button>
                </div>
              </div>
            </div>
          </div>
        </qb-panel>
      }
    </div>
  `,
})
export class GmCampaignsPage implements OnInit {
  readonly api = inject(ApiService);
  private readonly fb = inject(FormBuilder);
  private readonly toast = inject(ToastService);

  readonly systems = signal<LookupItem[]>([]);
  readonly genres = signal<LookupItem[]>([]);
  readonly campaigns = signal<Campaign[]>([]);
  readonly showCreate = signal(false);
  readonly uploadingId = signal<number | null>(null);

  readonly form = this.fb.nonNullable.group({
    title: ['', [Validators.required, Validators.minLength(3)]],
    systemId: ['1', Validators.required],
    genreId: ['1', Validators.required],
    difficulty: ['standard'],
    maxPlayers: [5, [Validators.required, Validators.min(1), Validators.max(20)]],
    visibility: ['public'],
    description: [''],
  });

  async ngOnInit(): Promise<void> {
    const [sRes, gRes] = await Promise.all([
      firstValueFrom(this.api.get<LookupItem[]>('/systems')),
      firstValueFrom(this.api.get<LookupItem[]>('/genres')),
    ]);
    this.systems.set(sRes.data);
    this.genres.set(gRes.data);
    if (sRes.data[0]) this.form.patchValue({ systemId: String(sRes.data[0].id) });
    if (gRes.data[0]) this.form.patchValue({ genreId: String(gRes.data[0].id) });
    await this.load();
  }

  async load(): Promise<void> {
    const res = await firstValueFrom(this.api.get<Campaign[]>('/me/campaigns', { role: 'owner' }));
    this.campaigns.set(res.data);
  }

  async create(): Promise<void> {
    if (this.form.invalid) return;
    const v = this.form.getRawValue();
    await firstValueFrom(
      this.api.post('/campaigns', {
        title: v.title,
        systemId: Number(v.systemId),
        genreId: Number(v.genreId),
        difficulty: v.difficulty,
        maxPlayers: Number(v.maxPlayers),
        visibility: v.visibility,
        description: v.description || null,
      })
    );
    this.showCreate.set(false);
    this.form.patchValue({ title: '', description: '' });
    this.toast.success('Campaign created');
    await this.load();
  }

  async uploadCover(campaignId: number, event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    this.uploadingId.set(campaignId);
    try {
      await firstValueFrom(this.api.upload(`/campaigns/${campaignId}/cover`, file));
      this.toast.success('Campaign cover updated');
      await this.load();
    } finally {
      this.uploadingId.set(null);
      input.value = '';
    }
  }

  async publish(id: number): Promise<void> {
    await firstValueFrom(this.api.post(`/campaigns/${id}/publish`));
    this.toast.success('Campaign published');
    await this.load();
  }

  async toggleRecruitment(c: Campaign): Promise<void> {
    await firstValueFrom(
      this.api.patch(`/campaigns/${c.id}/recruitment`, { recruitmentOpen: !c.recruitment_open })
    );
    this.toast.success('Recruitment updated');
    await this.load();
  }

  async deleteCampaign(id: number, title: string): Promise<void> {
    if (!confirm(`Delete "${title}" permanently? This cannot be undone.`)) return;
    await firstValueFrom(this.api.delete(`/campaigns/${id}`));
    this.toast.success('Campaign deleted');
    await this.load();
  }
}
