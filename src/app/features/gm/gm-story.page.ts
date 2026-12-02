import { Component, OnInit, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { ApiService } from '../../core/services/api.service';
import { ToastService } from '../../core/services/toast.service';
import { Campaign, Npc, Scene } from '../../core/models/api.models';
import { QbPanelComponent } from '../../shared/components/qb-panel.component';
import { QbButtonComponent } from '../../shared/components/qb-button.component';
import { QbStatusChipComponent } from '../../shared/components/qb-status-chip.component';
import { QbIconComponent } from '../../shared/components/qb-icon.component';

@Component({
  selector: 'app-gm-story-page',
  standalone: true,
  imports: [ReactiveFormsModule, QbPanelComponent, QbButtonComponent, QbStatusChipComponent, QbIconComponent],
  template: `
    <div class="d-flex flex-wrap justify-content-between align-items-center gap-3 mb-4">
      <h1 class="qb-h1 mb-0">Story, Scenes &amp; GM Notes</h1>
      <select class="qb-input" style="max-width: 280px;" [value]="campaignId()" (change)="onCampaignChange($event)">
        @for (c of campaigns(); track c.id) {
          <option [value]="c.id">{{ c.title }}</option>
        }
      </select>
    </div>

    <div class="row g-4">
      <div class="col-lg-7">
        <qb-panel title="Create scene" class="d-block mb-4">
          <form [formGroup]="sceneForm" (ngSubmit)="createScene()" class="row g-3">
            <div class="col-md-4">
              <label class="qb-field-label" for="sc-title">Scene title</label>
              <input id="sc-title" class="qb-input" formControlName="title" placeholder="The Velvet Arcade" />
            </div>
            <div class="col-md-4">
              <label class="qb-field-label" for="sc-loc">Location</label>
              <input id="sc-loc" class="qb-input" formControlName="locationText" placeholder="Boulevard District" />
            </div>
            <div class="col-md-4">
              <label class="qb-field-label" for="sc-env">Atmosphere / Mood</label>
              <input id="sc-env" class="qb-input" formControlName="environmentText" placeholder="Heavy rain, dim lamps" />
            </div>
            <div class="col-12">
              <label class="qb-field-label" for="sc-desc">Narration text</label>
              <textarea id="sc-desc" rows="3" class="qb-input" formControlName="description"></textarea>
            </div>
            <div class="col-12">
              <qb-button type="submit" variant="gm">Save scene</qb-button>
            </div>
          </form>
        </qb-panel>

        <qb-panel title="Scenes">
          <div class="d-flex flex-column gap-3">
            @for (sc of scenes(); track sc.id) {
              <div class="p-3 rounded" style="background: var(--qb-surface-2); border: 1px solid var(--qb-line);">
                <div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-2">
                  <div>
                    <strong>{{ sc.title }}</strong>
                    @if (sc.location_text || sc.environment_text) {
                      <div class="qb-caption" style="color: var(--qb-cyan);">
                        {{ sc.location_text }}{{ sc.environment_text ? ' · ' + sc.environment_text : '' }}
                      </div>
                    }
                  </div>
                  <div class="d-flex flex-wrap align-items-center gap-2">
                    <qb-status-chip [status]="sc.status === 'published' ? 'active' : 'draft'" [customLabel]="sc.status" />
                    <label class="qb-btn qb-btn-secondary py-1 px-2 mb-0 qb-small" style="min-height: 36px; cursor: pointer;">
                      <qb-icon name="image" [size]="15" />
                      {{ uploadingSceneId() === sc.id ? 'Uploading...' : 'Upload art' }}
                      <input type="file" accept="image/*" hidden (change)="uploadSceneImage(sc.id, $event)" />
                    </label>
                    <qb-button variant="gm" (clicked)="publishScene(sc.id)">Publish scene</qb-button>
                  </div>
                </div>
                @if (sc.image_url) {
                  <div class="qb-cover-16x9 mb-2" style="max-height: 180px;">
                    <img [src]="api.resolveAssetUrl(sc.image_url)" [alt]="sc.title" />
                  </div>
                }
                <p class="qb-small mb-0" style="color: var(--qb-text-muted);">{{ sc.description }}</p>
              </div>
            }
          </div>
        </qb-panel>
      </div>

      <div class="col-lg-5">
        <qb-panel title="NPCs" class="d-block mb-4">
          <form [formGroup]="npcForm" (ngSubmit)="createNpc()" class="d-flex flex-column gap-2 mb-3">
            <input class="qb-input" formControlName="name" placeholder="NPC name" />
            <input class="qb-input" formControlName="summary" placeholder="Public summary (for players)" />
            <input class="qb-input" formControlName="background" placeholder="GM-only secret background" />
            <qb-button type="submit" variant="secondary">Add NPC</qb-button>
          </form>
          @for (n of npcs(); track n.id) {
            <div class="p-2 rounded mb-2" style="background: var(--qb-surface-2);">
              <div class="fw-semibold qb-small">{{ n.name }}</div>
              <div class="qb-caption" style="color: var(--qb-text-muted);">{{ n.summary }}</div>
            </div>
          }
        </qb-panel>

        <qb-panel title="Private GM Notes">
          <form [formGroup]="noteForm" (ngSubmit)="createNote()" class="d-flex flex-column gap-2 mb-3">
            <input class="qb-input" formControlName="title" placeholder="Note title" />
            <textarea rows="2" class="qb-input" formControlName="body" placeholder="Never visible to players..."></textarea>
            <qb-button type="submit" variant="gm">Save private note</qb-button>
          </form>
          @for (note of notes(); track note.id) {
            <div class="p-2 rounded mb-2" style="background: var(--qb-surface-2); border-left: 3px solid var(--qb-violet);">
              <div class="fw-semibold qb-small">{{ note.title || 'Untitled note' }}</div>
              <div class="qb-caption" style="color: var(--qb-text-muted);">{{ note.body }}</div>
            </div>
          }
        </qb-panel>
      </div>
    </div>
  `,
})
export class GmStoryPage implements OnInit {
  readonly api = inject(ApiService);
  private readonly fb = inject(FormBuilder);
  private readonly toast = inject(ToastService);

  readonly campaigns = signal<Campaign[]>([]);
  readonly campaignId = signal(0);
  readonly scenes = signal<Scene[]>([]);
  readonly npcs = signal<Npc[]>([]);
  readonly notes = signal<Array<{ id: number; title: string | null; body: string }>>([]);
  readonly uploadingSceneId = signal<number | null>(null);

  readonly sceneForm = this.fb.nonNullable.group({
    title: ['', Validators.required],
    locationText: [''],
    environmentText: [''],
    description: [''],
  });

  readonly npcForm = this.fb.nonNullable.group({
    name: ['', Validators.required],
    summary: [''],
    background: [''],
  });

  readonly noteForm = this.fb.nonNullable.group({
    title: [''],
    body: ['', Validators.required],
  });

  async ngOnInit(): Promise<void> {
    const res = await firstValueFrom(this.api.get<Campaign[]>('/me/campaigns', { role: 'owner' }));
    this.campaigns.set(res.data);
    if (res.data[0]) {
      this.campaignId.set(res.data[0].id);
      await this.loadAll();
    }
  }

  async onCampaignChange(event: Event): Promise<void> {
    this.campaignId.set(Number((event.target as HTMLSelectElement).value));
    await this.loadAll();
  }

  async loadAll(): Promise<void> {
    const cid = this.campaignId();
    if (!cid) return;
    const [sc, np, nt] = await Promise.all([
      firstValueFrom(this.api.get<Scene[]>(`/campaigns/${cid}/scenes`)),
      firstValueFrom(this.api.get<Npc[]>(`/campaigns/${cid}/npcs`)),
      firstValueFrom(this.api.get<Array<{ id: number; title: string | null; body: string }>>(`/campaigns/${cid}/notes`)),
    ]);
    this.scenes.set(sc.data);
    this.npcs.set(np.data);
    this.notes.set(nt.data);
  }

  async createScene(): Promise<void> {
    if (this.sceneForm.invalid) return;
    await firstValueFrom(
      this.api.post(`/campaigns/${this.campaignId()}/scenes`, this.sceneForm.getRawValue())
    );
    this.sceneForm.reset({ title: '', locationText: '', environmentText: '', description: '' });
    this.toast.success('Scene saved');
    await this.loadAll();
  }

  async uploadSceneImage(sceneId: number, event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    this.uploadingSceneId.set(sceneId);
    try {
      await firstValueFrom(this.api.upload(`/scenes/${sceneId}/image`, file));
      this.toast.success('Scene image uploaded');
      await this.loadAll();
    } finally {
      this.uploadingSceneId.set(null);
      input.value = '';
    }
  }

  async publishScene(id: number): Promise<void> {
    await firstValueFrom(this.api.post(`/scenes/${id}/publish`));
    this.toast.success('Scene published');
    await this.loadAll();
  }

  async createNpc(): Promise<void> {
    if (this.npcForm.invalid) return;
    await firstValueFrom(
      this.api.post(`/campaigns/${this.campaignId()}/npcs`, {
        ...this.npcForm.getRawValue(),
        isRevealed: true,
      })
    );
    this.npcForm.reset({ name: '', summary: '', background: '' });
    this.toast.success('NPC added');
    await this.loadAll();
  }

  async createNote(): Promise<void> {
    if (this.noteForm.invalid) return;
    await firstValueFrom(
      this.api.post(`/campaigns/${this.campaignId()}/notes`, this.noteForm.getRawValue())
    );
    this.noteForm.reset({ title: '', body: '' });
    this.toast.success('Note saved');
    await this.loadAll();
  }
}
