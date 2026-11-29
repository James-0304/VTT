import { Component, OnInit, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { ApiService } from '../../core/services/api.service';
import { ToastService } from '../../core/services/toast.service';
import { Campaign, Quest } from '../../core/models/api.models';
import { QbPanelComponent } from '../../shared/components/qb-panel.component';
import { QbButtonComponent } from '../../shared/components/qb-button.component';
import { QbStatusChipComponent } from '../../shared/components/qb-status-chip.component';

@Component({
  selector: 'app-gm-quests-page',
  standalone: true,
  imports: [ReactiveFormsModule, QbPanelComponent, QbButtonComponent, QbStatusChipComponent],
  template: `
    <div class="d-flex flex-wrap justify-content-between align-items-center gap-3 mb-4">
      <h1 class="qb-h1 mb-0">Quest Editor</h1>
      <select class="qb-input" style="max-width: 280px;" [value]="selectedCampaignId()" (change)="onCampaignChange($event)">
        @for (c of campaigns(); track c.id) {
          <option [value]="c.id">{{ c.title }}</option>
        }
      </select>
    </div>

    <qb-panel title="Create new quest" class="d-block mb-4">
      <form [formGroup]="form" (ngSubmit)="createQuest()" class="row g-3">
        <div class="col-md-6">
          <label class="qb-field-label" for="q-title">Title</label>
          <input id="q-title" class="qb-input" formControlName="title" placeholder="Trace the Pier 9 Manifest" />
        </div>
        <div class="col-md-3">
          <label class="qb-field-label" for="q-cat">Category</label>
          <select id="q-cat" class="qb-input" formControlName="category">
            <option value="main">Main</option>
            <option value="side">Side</option>
            <option value="personal">Personal</option>
            <option value="bounty">Bounty</option>
            <option value="mystery">Mystery</option>
          </select>
        </div>
        <div class="col-md-3">
          <label class="qb-field-label" for="q-diff">Difficulty</label>
          <select id="q-diff" class="qb-input" formControlName="difficulty">
            <option value="trivial">Trivial</option>
            <option value="easy">Easy</option>
            <option value="moderate">Moderate</option>
            <option value="hard">Hard</option>
            <option value="deadly">Deadly</option>
          </select>
        </div>
        <div class="col-12">
          <label class="qb-field-label" for="q-desc">Description</label>
          <textarea id="q-desc" rows="2" class="qb-input" formControlName="description"></textarea>
        </div>
        <div class="col-md-8">
          <label class="qb-field-label" for="q-obj">Objectives (one per line)</label>
          <textarea id="q-obj" rows="2" class="qb-input" formControlName="objectivesText" placeholder="Question the dockmaster&#10;Recover the ledger"></textarea>
        </div>
        <div class="col-md-4">
          <label class="qb-field-label" for="q-xp">XP reward</label>
          <input id="q-xp" type="number" class="qb-input" formControlName="xpReward" />
        </div>
        <div class="col-12">
          <qb-button type="submit" variant="gm">Create &amp; assign to party</qb-button>
        </div>
      </form>
    </qb-panel>

    <div class="d-flex flex-column gap-3">
      @for (q of quests(); track q.id) {
        <qb-panel>
          <div class="d-flex flex-wrap justify-content-between align-items-start gap-2 mb-2">
            <div>
              <qb-status-chip [status]="q.status" />
              <h2 class="qb-h3 mt-2 mb-1">{{ q.title }}</h2>
              <p class="qb-small mb-0" style="color: var(--qb-text-muted);">{{ q.description }}</p>
            </div>
            <div class="d-flex flex-wrap gap-2">
              @if (q.status === 'draft') {
                <qb-button variant="gm" (clicked)="publishQuest(q.id)">Publish quest</qb-button>
              }
              @if (q.status === 'available') {
                <qb-button variant="primary" (clicked)="setStatus(q.id, 'active')">Set active</qb-button>
              }
              @if (q.status === 'available' || q.status === 'active') {
                <qb-button variant="secondary" (clicked)="setStatus(q.id, 'completed')">Complete</qb-button>
                <qb-button variant="danger" (clicked)="setStatus(q.id, 'failed')">Fail</qb-button>
              }
            </div>
          </div>

          @if (q.objectives.length > 0) {
            <div class="mt-3 pt-3 d-flex flex-column gap-2" style="border-top: 1px solid var(--qb-line);">
              @for (obj of q.objectives; track obj.id) {
                <label class="d-flex align-items-center gap-2 qb-small" style="cursor: pointer;">
                  <input
                    type="checkbox"
                    [checked]="obj.completed"
                    (change)="toggleObjective(q.id, obj.id, $event)"
                  />
                  <span>{{ obj.description }}</span>
                </label>
              }
            </div>
          }
        </qb-panel>
      }
    </div>
  `,
})
export class GmQuestsPage implements OnInit {
  private readonly api = inject(ApiService);
  private readonly fb = inject(FormBuilder);
  private readonly toast = inject(ToastService);

  readonly campaigns = signal<Campaign[]>([]);
  readonly selectedCampaignId = signal(0);
  readonly quests = signal<Quest[]>([]);

  readonly form = this.fb.nonNullable.group({
    title: ['', Validators.required],
    category: ['side'],
    difficulty: ['moderate'],
    description: [''],
    objectivesText: [''],
    xpReward: [200],
  });

  async ngOnInit(): Promise<void> {
    const res = await firstValueFrom(this.api.get<Campaign[]>('/me/campaigns', { role: 'owner' }));
    this.campaigns.set(res.data);
    if (res.data[0]) {
      this.selectedCampaignId.set(res.data[0].id);
      await this.loadQuests();
    }
  }

  async onCampaignChange(event: Event): Promise<void> {
    this.selectedCampaignId.set(Number((event.target as HTMLSelectElement).value));
    await this.loadQuests();
  }

  async loadQuests(): Promise<void> {
    const id = this.selectedCampaignId();
    if (!id) return;
    const res = await firstValueFrom(this.api.get<Quest[]>(`/campaigns/${id}/quests`));
    this.quests.set(res.data);
  }

  async createQuest(): Promise<void> {
    const cid = this.selectedCampaignId();
    if (!cid || this.form.invalid) return;
    const v = this.form.getRawValue();
    const res = await firstValueFrom(
      this.api.post<Quest>(`/campaigns/${cid}/quests`, {
        title: v.title,
        category: v.category,
        difficulty: v.difficulty,
        description: v.description || null,
        availability: 'board',
      })
    );
    const qid = res.data.id;
    const lines = v.objectivesText
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean);
    if (lines.length > 0) {
      await firstValueFrom(
        this.api.put(`/quests/${qid}/objectives`, {
          objectives: lines.map((description) => ({ description })),
        })
      );
    }
    if (v.xpReward > 0) {
      await firstValueFrom(
        this.api.put(`/quests/${qid}/rewards`, {
          rewards: [{ type: 'xp', amount: Number(v.xpReward), label: `${v.xpReward} XP` }],
        })
      );
    }
    await firstValueFrom(this.api.put(`/quests/${qid}/assignments`, { scope: 'party' }));
    this.form.patchValue({ title: '', description: '', objectivesText: '' });
    this.toast.success('Quest created');
    await this.loadQuests();
  }

  async publishQuest(id: number): Promise<void> {
    await firstValueFrom(this.api.post(`/quests/${id}/publish`, { status: 'available' }));
    this.toast.success('Quest published');
    await this.loadQuests();
  }

  async setStatus(id: number, status: 'available' | 'active' | 'completed' | 'failed'): Promise<void> {
    await firstValueFrom(this.api.patch(`/quests/${id}/status`, { status }));
    this.toast.success('Quest updated');
    await this.loadQuests();
  }

  async toggleObjective(questId: number, objectiveId: number, event: Event): Promise<void> {
    const completed = (event.target as HTMLInputElement).checked;
    await firstValueFrom(
      this.api.patch(`/quests/${questId}/objectives/${objectiveId}/progress`, { completed })
    );
    await this.loadQuests();
  }
}
