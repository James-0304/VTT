import { Component, OnInit, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { ApiService } from '../../core/services/api.service';
import { ToastService } from '../../core/services/toast.service';
import { Character, LookupItem } from '../../core/models/api.models';
import { QbPanelComponent } from '../../shared/components/qb-panel.component';
import { QbButtonComponent } from '../../shared/components/qb-button.component';
import { QbStatusChipComponent } from '../../shared/components/qb-status-chip.component';
import { QbEmptyStateComponent } from '../../shared/components/qb-empty-state.component';

@Component({
  selector: 'app-characters-page',
  standalone: true,
  imports: [ReactiveFormsModule, QbPanelComponent, QbButtonComponent, QbStatusChipComponent, QbEmptyStateComponent],
  template: `
    <div class="qb-container py-4">
      <div class="d-flex flex-wrap align-items-center justify-content-between gap-3 mb-4">
        <h1 class="qb-h1 mb-0">Characters</h1>
        <qb-button variant="primary" (clicked)="startCreate()">New character</qb-button>
      </div>

      @if (showCreate()) {
        <qb-panel title="Create character" class="d-block mb-4">
          <form [formGroup]="createForm" (ngSubmit)="create()" class="row g-3">
            <div class="col-md-4">
              <label class="qb-field-label" for="ch-name">Name</label>
              <input id="ch-name" class="qb-input" formControlName="name" placeholder="Lyra Mercer" />
            </div>
            <div class="col-md-4">
              <label class="qb-field-label" for="ch-sys">System</label>
              <select id="ch-sys" class="qb-input" formControlName="systemId">
                @for (s of systems(); track s.id) {
                  <option [value]="s.id">{{ s.name }}</option>
                }
              </select>
            </div>
            <div class="col-md-4">
              <label class="qb-field-label" for="ch-role">Class / role</label>
              <input id="ch-role" class="qb-input" formControlName="classRole" placeholder="Arcane Detective" />
            </div>
            <div class="col-12">
              <label class="qb-field-label" for="ch-bg">Background</label>
              <textarea id="ch-bg" rows="2" class="qb-input" formControlName="background"></textarea>
            </div>
            <div class="col-12 d-flex gap-2">
              <qb-button type="submit" variant="primary">Save character</qb-button>
              <qb-button type="button" variant="secondary" (clicked)="showCreate.set(false)">Cancel</qb-button>
            </div>
          </form>
        </qb-panel>
      }

      @if (characters().length === 0 && !loading()) {
        <qb-empty-state
          title="No characters yet"
          message="You have no characters. Build one to apply to a campaign."
          actionLabel="Build a character"
          (action)="startCreate()"
        />
      } @else {
        <div class="row g-4">
          <div class="col-lg-4">
            <div class="d-flex flex-column gap-2">
              @for (ch of characters(); track ch.id) {
                <button
                  type="button"
                  class="qb-panel text-start w-100"
                  [style.border-color]="selected()?.id === ch.id ? 'var(--qb-flamingo)' : 'var(--qb-line)'"
                  (click)="selectCharacter(ch.id)"
                >
                  <div class="d-flex justify-content-between align-items-center">
                    <strong>{{ ch.name }}</strong>
                    <span class="qb-mono qb-caption" style="color: var(--qb-amber);">Lv {{ ch.level }}</span>
                  </div>
                  <div class="qb-caption mt-1" style="color: var(--qb-text-muted);">
                    {{ ch.class_role || 'Adventurer' }} &middot; {{ ch.system_name }}
                  </div>
                </button>
              }
            </div>
          </div>

          <div class="col-lg-8">
            @if (selected(); as ch) {
              @if (ch.reviews?.length && ch.reviews![0].status !== 'approved') {
                <div class="p-3 rounded mb-3" style="background: var(--qb-surface-2); border-left: 4px solid var(--qb-violet);">
                  <div class="d-flex align-items-center gap-2 mb-1">
                    <qb-status-chip [status]="ch.reviews![0].status" />
                    <span class="qb-small fw-semibold">{{ ch.reviews![0].campaign_title }}</span>
                  </div>
                  @if (ch.reviews![0].comment) {
                    <div class="qb-small" style="color: var(--qb-text-muted);">{{ ch.reviews![0].comment }}</div>
                  }
                </div>
              }

              <qb-panel>
                <div class="row g-4">
                  <div class="col-md-5">
                    <h2 class="qb-h2 mb-1">{{ ch.name }}</h2>
                    <div class="qb-small mb-2" style="color: var(--qb-cyan);">{{ ch.class_role || 'Adventurer' }}</div>
                    <div class="qb-mono qb-small mb-3" style="color: var(--qb-amber);">
                      Level {{ ch.level }} &middot; {{ ch.experience }} XP
                    </div>
                    <div class="d-flex flex-wrap gap-2 mb-3">
                      <qb-button variant="secondary" (clicked)="duplicate(ch.id)">Duplicate</qb-button>
                      <qb-button variant="danger" (clicked)="remove(ch.id)">Delete</qb-button>
                    </div>
                    <p class="qb-small mb-0" style="color: var(--qb-text-muted);">
                      {{ ch.background || 'No background written yet.' }}
                    </p>
                  </div>

                  <div class="col-md-7">
                    <div class="d-flex justify-content-between align-items-center mb-2">
                      <h3 class="qb-h3 mb-0">Attributes</h3>
                      <qb-button variant="quiet" (clicked)="addAttribute()">+ Add stat</qb-button>
                    </div>
                    <div class="row g-2 mb-3">
                      @for (attr of attrList(); track $index) {
                        <div class="col-4">
                          <div class="p-2 rounded text-center" style="background: var(--qb-surface-2); border: 1px solid var(--qb-line);">
                            <input
                              class="form-control form-control-sm text-center border-0 bg-transparent p-0 qb-caption"
                              [value]="attr.attr_key"
                              (change)="updateAttrKey($index, $event)"
                            />
                            <input
                              type="number"
                              class="form-control form-control-sm text-center border-0 bg-transparent p-0 qb-mono fs-5"
                              [value]="attr.attr_value"
                              (change)="updateAttrVal($index, $event)"
                            />
                          </div>
                        </div>
                      }
                    </div>
                    <qb-button variant="primary" (clicked)="saveAttributes()">Save attributes</qb-button>

                    <hr class="my-4" style="border-color: var(--qb-line);" />

                    <div class="d-flex gap-2 mb-3">
                      <button type="button" class="qb-btn qb-small py-1 px-2" [class.qb-btn-primary]="activeTab() === 'skills'" [class.qb-btn-secondary]="activeTab() !== 'skills'" (click)="activeTab.set('skills')">Skills</button>
                      <button type="button" class="qb-btn qb-small py-1 px-2" [class.qb-btn-primary]="activeTab() === 'items'" [class.qb-btn-secondary]="activeTab() !== 'items'" (click)="activeTab.set('items')">Inventory</button>
                    </div>

                    @if (activeTab() === 'skills') {
                      <div class="d-flex flex-column gap-2 mb-2">
                        @for (sk of ch.skills || []; track $index) {
                          <div class="p-2 rounded d-flex justify-content-between qb-small" style="background: var(--qb-surface-2);">
                            <span>{{ sk.name }} <span class="qb-caption" style="color: var(--qb-text-muted);">({{ sk.kind }})</span></span>
                            @if (sk.rank_value !== null) {
                              <span class="qb-mono" style="color: var(--qb-cyan);">+{{ sk.rank_value }}</span>
                            }
                          </div>
                        }
                      </div>
                    } @else {
                      <div class="d-flex flex-column gap-2">
                        @for (it of ch.items || []; track $index) {
                          <div class="p-2 rounded d-flex justify-content-between qb-small" style="background: var(--qb-surface-2);">
                            <span>{{ it.name }}</span>
                            <span class="qb-mono" style="color: var(--qb-amber);">x{{ it.quantity }}</span>
                          </div>
                        }
                      </div>
                    }
                  </div>
                </div>
              </qb-panel>
            }
          </div>
        </div>
      }
    </div>
  `,
})
export class CharactersPage implements OnInit {
  private readonly api = inject(ApiService);
  private readonly fb = inject(FormBuilder);
  private readonly toast = inject(ToastService);

  readonly systems = signal<LookupItem[]>([]);
  readonly characters = signal<Character[]>([]);
  readonly selected = signal<Character | null>(null);
  readonly attrList = signal<Array<{ attr_key: string; attr_value: number }>>([]);
  readonly activeTab = signal<'skills' | 'items'>('skills');
  readonly showCreate = signal(false);
  readonly loading = signal(true);

  readonly createForm = this.fb.nonNullable.group({
    name: ['', Validators.required],
    systemId: ['1', Validators.required],
    classRole: [''],
    background: [''],
  });

  async ngOnInit(): Promise<void> {
    const sysRes = await firstValueFrom(this.api.get<LookupItem[]>('/systems'));
    this.systems.set(sysRes.data);
    if (sysRes.data[0]) {
      this.createForm.patchValue({ systemId: String(sysRes.data[0].id) });
    }
    await this.loadList();
  }

  async loadList(): Promise<void> {
    this.loading.set(true);
    try {
      const res = await firstValueFrom(this.api.get<Character[]>('/me/characters'));
      this.characters.set(res.data);
      if (res.data.length > 0) {
        await this.selectCharacter(res.data[0].id);
      } else {
        this.selected.set(null);
      }
    } finally {
      this.loading.set(false);
    }
  }

  async selectCharacter(id: number): Promise<void> {
    const res = await firstValueFrom(this.api.get<Character>(`/characters/${id}`));
    this.selected.set(res.data);
    this.attrList.set([...(res.data.attributes || [])]);
  }

  startCreate(): void {
    this.showCreate.set(true);
  }

  async create(): Promise<void> {
    if (this.createForm.invalid) return;
    const val = this.createForm.getRawValue();
    const res = await firstValueFrom(
      this.api.post<Character>('/me/characters', {
        name: val.name,
        systemId: Number(val.systemId),
        classRole: val.classRole || null,
        background: val.background || null,
      })
    );
    this.showCreate.set(false);
    this.createForm.patchValue({ name: '', classRole: '', background: '' });
    this.toast.success('Character saved');
    await this.loadList();
    await this.selectCharacter(res.data.id);
  }

  addAttribute(): void {
    this.attrList.update((list) => [...list, { attr_key: 'NEW', attr_value: 10 }]);
  }

  updateAttrKey(idx: number, event: Event): void {
    const val = (event.target as HTMLInputElement).value;
    this.attrList.update((list) => list.map((a, i) => (i === idx ? { ...a, attr_key: val } : a)));
  }

  updateAttrVal(idx: number, event: Event): void {
    const val = Number((event.target as HTMLInputElement).value);
    this.attrList.update((list) => list.map((a, i) => (i === idx ? { ...a, attr_value: val } : a)));
  }

  async saveAttributes(): Promise<void> {
    const ch = this.selected();
    if (!ch) return;
    await firstValueFrom(
      this.api.put(`/characters/${ch.id}/attributes`, {
        attributes: this.attrList().map((a) => ({ key: a.attr_key, value: a.attr_value })),
      })
    );
    this.toast.success('Attributes saved');
    await this.selectCharacter(ch.id);
  }

  async duplicate(id: number): Promise<void> {
    await firstValueFrom(this.api.post(`/characters/${id}/duplicate`));
    this.toast.success('Character duplicated');
    await this.loadList();
  }

  async remove(id: number): Promise<void> {
    await firstValueFrom(this.api.delete(`/characters/${id}`));
    this.toast.success('Character deleted');
    await this.loadList();
  }
}
