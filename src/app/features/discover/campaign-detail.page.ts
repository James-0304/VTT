import { Component, OnInit, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { ApiService } from '../../core/services/api.service';
import { ToastService } from '../../core/services/toast.service';
import { Campaign, Character } from '../../core/models/api.models';
import { QbPanelComponent } from '../../shared/components/qb-panel.component';
import { QbStatusChipComponent } from '../../shared/components/qb-status-chip.component';
import { QbButtonComponent } from '../../shared/components/qb-button.component';

@Component({
  selector: 'app-campaign-detail-page',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink, QbPanelComponent, QbStatusChipComponent, QbButtonComponent],
  template: `
    <div class="qb-container py-4">
      @if (loading()) {
        <div class="qb-panel">Loading campaign...</div>
      } @else if (campaign(); as c) {
        <div class="d-flex flex-wrap align-items-center justify-content-between gap-3 mb-4">
          <div>
            <div class="d-flex align-items-center gap-2 mb-2">
              <qb-status-chip [status]="c.status" />
              <span class="qb-small" style="color: var(--qb-cyan);">
                {{ c.system_name }} &middot; {{ c.genre_name }}
              </span>
            </div>
            <h1 class="qb-h1 mb-1">{{ c.title }}</h1>
            <div class="qb-small" style="color: var(--qb-text-muted);">
              Run by {{ c.owner_display_name || c.owner_username }}
            </div>
          </div>

          <div class="d-flex flex-wrap gap-2">
            @if (c.isOwner || c.isMember) {
              <a [routerLink]="['/campaigns', c.id, 'quests']" class="qb-btn qb-btn-primary">
                Open Quest Board
              </a>
            }
            @if (c.isOwner) {
              <a routerLink="/gm/campaigns" class="qb-btn qb-btn-gm">Manage in GM Studio</a>
            }
          </div>
        </div>

        <div class="row g-4">
          <div class="col-lg-8">
            @if (c.cover_url) {
              <div class="qb-cover-16x9 mb-4" style="max-height: 320px;">
                <img [src]="api.resolveAssetUrl(c.cover_url)" [alt]="c.title" />
              </div>
            }
            <qb-panel title="Campaign overview" class="d-block mb-4">
              <p class="qb-body-lg mb-3">{{ c.description || 'No description yet.' }}</p>
              @if (c.story_background) {
                <h4 class="qb-h3 mt-4 mb-2">Story background</h4>
                <p class="qb-narration mb-0" style="color: var(--qb-text-muted);">{{ c.story_background }}</p>
              }
              @if (c.requirements) {
                <h4 class="qb-h3 mt-4 mb-2">Player requirements</h4>
                <p class="qb-small mb-0" style="color: var(--qb-text-muted);">{{ c.requirements }}</p>
              }
            </qb-panel>

            @if (c.chapters?.length) {
              <qb-panel title="Chapters">
                <div class="d-flex flex-column gap-2">
                  @for (ch of c.chapters; track ch.id) {
                    <div class="p-3 rounded" style="background: var(--qb-surface-2); border: 1px solid var(--qb-line);">
                      <div class="d-flex justify-content-between align-items-center">
                        <strong>{{ ch.position }}. {{ ch.title }}</strong>
                        <qb-status-chip [status]="ch.status" />
                      </div>
                      @if (ch.summary) {
                        <p class="qb-small mb-0 mt-1" style="color: var(--qb-text-muted);">{{ ch.summary }}</p>
                      }
                    </div>
                  }
                </div>
              </qb-panel>
            }
          </div>

          <div class="col-lg-4">
            <qb-panel title="Seats &amp; application" [raised]="true">
              <div class="d-flex justify-content-between qb-small mb-3">
                <span style="color: var(--qb-text-muted);">Open seats</span>
                <span class="qb-mono">
                  @if ((c.open_slots ?? 0) === 0) {
                    <span style="color: var(--qb-amber);">Full</span>
                  } @else {
                    {{ c.open_slots }} / {{ c.max_players }}
                  }
                </span>
              </div>

              @if (c.isOwner) {
                <p class="qb-small mb-0" style="color: var(--qb-violet);">You are the Game Master for this campaign.</p>
              } @else if (c.isMember) {
                <p class="qb-small mb-3" style="color: var(--qb-success);">You are an active member of this party.</p>
                <a [routerLink]="['/campaigns', c.id, 'quests']" class="qb-btn qb-btn-primary w-100">Go to Quest Board</a>
              } @else if (c.myApplication) {
                <div class="p-3 rounded mb-3" style="background: var(--qb-surface-1); border: 1px solid var(--qb-line);">
                  <div class="d-flex justify-content-between align-items-center mb-2">
                    <span class="qb-small fw-semibold">Your application</span>
                    <qb-status-chip [status]="c.myApplication.status" />
                  </div>
                  <p class="qb-caption mb-0" style="color: var(--qb-text-muted);">
                    You will be notified once the GM reviews your application.
                  </p>
                </div>
                <qb-button variant="danger" (clicked)="cancelApplication()">Cancel application</qb-button>
              } @else if (c.recruitment_open) {
                <form [formGroup]="applyForm" (ngSubmit)="apply()">
                  <div class="mb-3">
                    <label class="qb-field-label" for="apply-char">Character (optional)</label>
                    <select id="apply-char" class="qb-input" formControlName="characterId">
                      <option value="">Choose later</option>
                      @for (ch of myCharacters(); track ch.id) {
                        <option [value]="ch.id">{{ ch.name }} ({{ ch.class_role || 'Adventurer' }})</option>
                      }
                    </select>
                  </div>
                  <div class="mb-3">
                    <label class="qb-field-label" for="apply-msg">Pitch to the GM</label>
                    <textarea id="apply-msg" rows="3" class="qb-input" formControlName="message" placeholder="Tell the GM about your character idea and availability..."></textarea>
                  </div>
                  <qb-button type="submit" variant="primary" [loading]="submitting()">
                    {{ (c.open_slots ?? 0) === 0 ? 'Join waitlist' : 'Apply to campaign' }}
                  </qb-button>
                </form>
              } @else {
                <p class="qb-small mb-0" style="color: var(--qb-text-muted);">Recruitment is currently closed.</p>
              }
            </qb-panel>
          </div>
        </div>
      }
    </div>
  `,
})
export class CampaignDetailPage implements OnInit {
  private readonly route = inject(ActivatedRoute);
  readonly api = inject(ApiService);
  private readonly toast = inject(ToastService);
  private readonly fb = inject(FormBuilder);

  readonly campaign = signal<Campaign | null>(null);
  readonly myCharacters = signal<Character[]>([]);
  readonly loading = signal(true);
  readonly submitting = signal(false);

  readonly applyForm = this.fb.nonNullable.group({
    characterId: [''],
    message: [''],
  });

  async ngOnInit(): Promise<void> {
    const id = Number(this.route.snapshot.paramMap.get('id'));
    await this.load(id);
  }

  private async load(id: number): Promise<void> {
    this.loading.set(true);
    try {
      const [campRes, charRes] = await Promise.all([
        firstValueFrom(this.api.get<Campaign>(`/campaigns/${id}`)),
        firstValueFrom(this.api.get<Character[]>('/me/characters')),
      ]);
      this.campaign.set(campRes.data);
      this.myCharacters.set(charRes.data);
    } finally {
      this.loading.set(false);
    }
  }

  async apply(): Promise<void> {
    const c = this.campaign();
    if (!c) return;
    this.submitting.set(true);
    try {
      const val = this.applyForm.getRawValue();
      await firstValueFrom(
        this.api.post(`/campaigns/${c.id}/applications`, {
          characterId: val.characterId ? Number(val.characterId) : null,
          message: val.message || null,
        })
      );
      this.toast.success('Application sent');
      await this.load(c.id);
    } catch (err: unknown) {
      const e = err as { error?: { error?: { message?: string } } };
      this.toast.error('Application failed', e?.error?.error?.message || 'Try again.');
    } finally {
      this.submitting.set(false);
    }
  }

  async cancelApplication(): Promise<void> {
    const c = this.campaign();
    if (!c?.myApplication) return;
    await firstValueFrom(this.api.delete(`/applications/${c.myApplication.id}`));
    this.toast.success('Application cancelled');
    await this.load(c.id);
  }
}
