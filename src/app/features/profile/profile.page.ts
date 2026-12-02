import { Component, OnInit, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { ApiService } from '../../core/services/api.service';
import { AuthService } from '../../core/services/auth.service';
import { ToastService } from '../../core/services/toast.service';
import { LookupItem } from '../../core/models/api.models';
import { QbPanelComponent } from '../../shared/components/qb-panel.component';
import { QbButtonComponent } from '../../shared/components/qb-button.component';

@Component({
  selector: 'app-profile-page',
  standalone: true,
  imports: [ReactiveFormsModule, QbPanelComponent, QbButtonComponent],
  template: `
    <div class="qb-container py-4">
      <h1 class="qb-h1 mb-4">Profile &amp; Preferences</h1>

      <div class="row g-4">
        <div class="col-lg-7">
          <qb-panel title="Identity &amp; bio">
            <form [formGroup]="profileForm" (ngSubmit)="saveProfile()">
              <div class="row g-3">
                <div class="col-md-6">
                  <label class="qb-field-label" for="prof-display">Display name</label>
                  <input id="prof-display" class="qb-input" formControlName="displayName" />
                </div>
                <div class="col-md-6">
                  <label class="qb-field-label" for="prof-exp">Experience level</label>
                  <select id="prof-exp" class="qb-input" formControlName="experience">
                    <option value="newcomer">Newcomer</option>
                    <option value="casual">Casual</option>
                    <option value="experienced">Experienced</option>
                    <option value="veteran">Veteran</option>
                  </select>
                </div>
                <div class="col-md-6">
                  <label class="qb-field-label" for="prof-tz">Time zone</label>
                  <input id="prof-tz" class="qb-input" formControlName="timeZone" placeholder="Asia/Manila" />
                </div>
                <div class="col-md-6">
                  <label class="qb-field-label" for="prof-vis">Profile visibility</label>
                  <select id="prof-vis" class="qb-input" formControlName="visibility">
                    <option value="public">Public</option>
                    <option value="members">Campaign members only</option>
                    <option value="private">Private</option>
                  </select>
                </div>
                <div class="col-12">
                  <label class="qb-field-label" for="prof-playstyle">Playstyle</label>
                  <input id="prof-playstyle" class="qb-input" formControlName="playstyle" placeholder="Roleplay-heavy, tactical, mystery" />
                </div>
                <div class="col-12">
                  <label class="qb-field-label" for="prof-bio">Gaming biography</label>
                  <textarea id="prof-bio" rows="3" class="qb-input" formControlName="bio"></textarea>
                </div>
                <div class="col-12">
                  <label class="qb-field-label" for="prof-gm">GM experience notes</label>
                  <textarea id="prof-gm" rows="2" class="qb-input" formControlName="gmExperienceNotes"></textarea>
                </div>
                <div class="col-12 pt-2 border-top" style="border-color: var(--qb-line) !important;">
                  <div class="qb-field-label">Session notifications &amp; reminders</div>
                  <div class="d-flex flex-wrap gap-4">
                    <label class="d-inline-flex align-items-center gap-2 qb-small" style="cursor: pointer;">
                      <input type="checkbox" formControlName="notifyEmail" />
                      <span>Email reminders (24h &amp; 1h before session + schedule updates)</span>
                    </label>
                    <label class="d-inline-flex align-items-center gap-2 qb-small" style="cursor: pointer;">
                      <input type="checkbox" formControlName="notifyInApp" />
                      <span>In-app notifications</span>
                    </label>
                  </div>
                </div>
              </div>
              <div class="mt-3">
                <qb-button type="submit" variant="primary" [loading]="savingProfile()">Save profile</qb-button>
              </div>
            </form>
          </qb-panel>
        </div>

        <div class="col-lg-5">
          <qb-panel title="Preferred systems &amp; genres">
            <p class="qb-small mb-3" style="color: var(--qb-text-muted);">
              Your selections pre-fill campaign discovery filters.
            </p>
            <div class="mb-3">
              <div class="qb-field-label">RPG systems</div>
              <div class="d-flex flex-wrap gap-2">
                @for (sys of systems(); track sys.id) {
                  <button
                    type="button"
                    class="qb-btn qb-small py-1 px-2"
                    [class.qb-btn-primary]="selectedSystems().has(sys.id)"
                    [class.qb-btn-secondary]="!selectedSystems().has(sys.id)"
                    (click)="toggleSystem(sys.id)"
                  >
                    {{ sys.name }}
                  </button>
                }
              </div>
            </div>

            <div class="mb-4">
              <div class="qb-field-label">Genres</div>
              <div class="d-flex flex-wrap gap-2">
                @for (g of genres(); track g.id) {
                  <button
                    type="button"
                    class="qb-btn qb-small py-1 px-2"
                    [class.qb-btn-primary]="selectedGenres().has(g.id)"
                    [class.qb-btn-secondary]="!selectedGenres().has(g.id)"
                    (click)="toggleGenre(g.id)"
                  >
                    {{ g.name }}
                  </button>
                }
              </div>
            </div>

            <qb-button variant="secondary" [loading]="savingPrefs()" (clicked)="savePreferences()">
              Save preferences
            </qb-button>
          </qb-panel>
        </div>
      </div>
    </div>
  `,
})
export class ProfilePage implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly api = inject(ApiService);
  private readonly auth = inject(AuthService);
  private readonly toast = inject(ToastService);

  readonly systems = signal<LookupItem[]>([]);
  readonly genres = signal<LookupItem[]>([]);
  readonly selectedSystems = signal<Set<number>>(new Set());
  readonly selectedGenres = signal<Set<number>>(new Set());
  readonly savingProfile = signal(false);
  readonly savingPrefs = signal(false);

  readonly profileForm = this.fb.nonNullable.group({
    displayName: ['', Validators.required],
    experience: ['newcomer' as 'newcomer' | 'casual' | 'experienced' | 'veteran'],
    timeZone: ['UTC'],
    visibility: ['public' as 'public' | 'members' | 'private'],
    playstyle: [''],
    bio: [''],
    gmExperienceNotes: [''],
    notifyEmail: [true],
    notifyInApp: [true],
  });

  async ngOnInit(): Promise<void> {
    const [sysRes, genRes, me] = await Promise.all([
      firstValueFrom(this.api.get<LookupItem[]>('/systems')),
      firstValueFrom(this.api.get<LookupItem[]>('/genres')),
      this.auth.loadMe(),
    ]);
    this.systems.set(sysRes.data);
    this.genres.set(genRes.data);
    this.profileForm.patchValue({
      displayName: me.display_name || me.username,
      experience: me.experience || 'newcomer',
      timeZone: me.time_zone || 'UTC',
      visibility: me.visibility || 'public',
      playstyle: me.playstyle || '',
      bio: me.bio || '',
      gmExperienceNotes: me.gm_experience_notes || '',
      notifyEmail: Boolean(me.notify_email ?? true),
      notifyInApp: Boolean(me.notify_in_app ?? true),
    });
    this.selectedSystems.set(new Set((me.preferredSystems || []).map((s) => s.id)));
    this.selectedGenres.set(new Set((me.preferredGenres || []).map((g) => g.id)));
  }

  toggleSystem(id: number): void {
    this.selectedSystems.update((set) => {
      const next = new Set(set);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  toggleGenre(id: number): void {
    this.selectedGenres.update((set) => {
      const next = new Set(set);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  async saveProfile(): Promise<void> {
    if (this.profileForm.invalid) return;
    this.savingProfile.set(true);
    try {
      const val = this.profileForm.getRawValue();
      await firstValueFrom(
        this.api.patch('/me', {
          timeZone: val.timeZone,
          notifyEmail: val.notifyEmail,
          notifyInApp: val.notifyInApp,
        })
      );
      await firstValueFrom(
        this.api.patch('/me/profile', {
          displayName: val.displayName,
          experience: val.experience,
          visibility: val.visibility,
          playstyle: val.playstyle || null,
          bio: val.bio || null,
          gmExperienceNotes: val.gmExperienceNotes || null,
        })
      );
      await this.auth.loadMe();
      this.toast.success('Profile saved');
    } finally {
      this.savingProfile.set(false);
    }
  }

  async savePreferences(): Promise<void> {
    this.savingPrefs.set(true);
    try {
      await firstValueFrom(
        this.api.put('/me/preferences', {
          systemIds: Array.from(this.selectedSystems()),
          genreIds: Array.from(this.selectedGenres()),
          availability: [],
        })
      );
      await this.auth.loadMe();
      this.toast.success('Preferences saved');
    } finally {
      this.savingPrefs.set(false);
    }
  }
}
