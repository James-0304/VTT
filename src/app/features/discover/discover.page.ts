import { Component, OnInit, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { ApiService } from '../../core/services/api.service';
import { AuthService } from '../../core/services/auth.service';
import { Campaign, LookupItem } from '../../core/models/api.models';
import { QbPanelComponent } from '../../shared/components/qb-panel.component';
import { QbStatusChipComponent } from '../../shared/components/qb-status-chip.component';
import { QbButtonComponent } from '../../shared/components/qb-button.component';
import { QbEmptyStateComponent } from '../../shared/components/qb-empty-state.component';
import { QbIconComponent } from '../../shared/components/qb-icon.component';

@Component({
  selector: 'app-discover-page',
  standalone: true,
  imports: [
    ReactiveFormsModule,
    RouterLink,
    QbPanelComponent,
    QbStatusChipComponent,
    QbButtonComponent,
    QbEmptyStateComponent,
    QbIconComponent,
  ],
  template: `
    <div class="qb-container py-4">
      <div class="d-flex flex-wrap align-items-end justify-content-between gap-3 mb-4">
        <div>
          <h1 class="qb-h1 mb-1">Discover campaigns</h1>
          <p class="qb-small mb-0" style="color: var(--qb-text-muted);">
            Find a theatre-of-the-mind table by RPG system, genre, difficulty, and open seats.
          </p>
        </div>
        <a routerLink="/gm/campaigns" class="qb-btn qb-btn-gm">Host a campaign</a>
      </div>

      <qb-panel class="d-block mb-4">
        <form [formGroup]="filterForm" (ngSubmit)="search()" class="row g-3 align-items-end">
          <div class="col-md-3">
            <label class="qb-field-label" for="disc-q">Search</label>
            <input id="disc-q" class="qb-input" formControlName="q" placeholder="Title or story hook" />
          </div>
          <div class="col-md-2">
            <label class="qb-field-label" for="disc-sys">System</label>
            <select id="disc-sys" class="qb-input" formControlName="systemId">
              <option value="">All systems</option>
              @for (s of systems(); track s.id) {
                <option [value]="s.id">{{ s.name }}</option>
              }
            </select>
          </div>
          <div class="col-md-2">
            <label class="qb-field-label" for="disc-genre">Genre</label>
            <select id="disc-genre" class="qb-input" formControlName="genreId">
              <option value="">All genres</option>
              @for (g of genres(); track g.id) {
                <option [value]="g.id">{{ g.name }}</option>
              }
            </select>
          </div>
          <div class="col-md-2">
            <label class="qb-field-label" for="disc-diff">Difficulty</label>
            <select id="disc-diff" class="qb-input" formControlName="difficulty">
              <option value="">Any difficulty</option>
              <option value="beginner">Beginner</option>
              <option value="standard">Standard</option>
              <option value="hard">Hard</option>
              <option value="deadly">Deadly</option>
            </select>
          </div>
          <div class="col-md-3 d-flex gap-2">
            <qb-button type="submit" variant="primary">Filter</qb-button>
            <qb-button type="button" variant="secondary" (clicked)="clearFilters()">Clear</qb-button>
          </div>
        </form>
      </qb-panel>

      @if (loading()) {
        <div class="qb-panel text-center py-5">Loading campaigns...</div>
      } @else if (campaigns().length === 0) {
        <qb-empty-state
          title="No campaigns match"
          message="No campaigns match these filters. Clear a filter or browse all open campaigns."
          actionLabel="Clear filters"
          actionVariant="secondary"
          (action)="clearFilters()"
        />
      } @else {
        <div class="row g-4">
          @for (c of campaigns(); track c.id) {
            <div class="col-md-6 col-lg-4">
              <article class="qb-panel h-100 d-flex flex-column justify-content-between">
                <div>
                  @if (c.cover_url) {
                    <div class="qb-cover-16x9 mb-3">
                      <img [src]="api.resolveAssetUrl(c.cover_url)" [alt]="c.title" />
                    </div>
                  }
                  <div class="d-flex align-items-center justify-content-between gap-2 mb-2">
                    <qb-status-chip [status]="c.status" />
                    <button
                      type="button"
                      class="qb-btn qb-btn-quiet p-1"
                      style="min-height: 32px;"
                      [style.color]="c.is_favorite ? 'var(--qb-flamingo)' : 'var(--qb-text-muted)'"
                      [attr.aria-label]="c.is_favorite ? 'Remove favorite' : 'Save favorite'"
                      (click)="toggleFavorite(c)"
                    >
                      <qb-icon name="heart" [size]="18" />
                    </button>
                  </div>

                  <h2 class="qb-h3 mb-1">{{ c.title }}</h2>
                  <div class="qb-caption mb-2" style="color: var(--qb-cyan);">
                    {{ c.system_name }} &middot; {{ c.genre_name }} &middot; {{ c.difficulty }}
                  </div>
                  <p class="qb-small mb-3" style="color: var(--qb-text-muted);">
                    {{ c.description || 'No description provided yet.' }}
                  </p>
                </div>

                <div class="pt-3 d-flex align-items-center justify-content-between gap-2" style="border-top: 1px solid var(--qb-line);">
                  <div class="qb-small qb-mono">
                    @if ((c.open_slots ?? 0) === 0) {
                      <span style="color: var(--qb-amber);">Full (Waitlist)</span>
                    } @else {
                      <span style="color: var(--qb-success);">{{ c.open_slots }}/{{ c.max_players }} open</span>
                    }
                  </div>
                  <a [routerLink]="['/discover', c.id]" class="qb-btn qb-btn-primary py-1 px-3" style="min-height: 36px;">
                    View campaign
                  </a>
                </div>
              </article>
            </div>
          }
        </div>
      }
    </div>
  `,
})
export class DiscoverPage implements OnInit {
  private readonly fb = inject(FormBuilder);
  readonly api = inject(ApiService);
  private readonly auth = inject(AuthService);

  readonly systems = signal<LookupItem[]>([]);
  readonly genres = signal<LookupItem[]>([]);
  readonly campaigns = signal<Campaign[]>([]);
  readonly loading = signal(true);

  readonly filterForm = this.fb.nonNullable.group({
    q: [''],
    systemId: [''],
    genreId: [''],
    difficulty: [''],
  });

  async ngOnInit(): Promise<void> {
    const [sysRes, genRes] = await Promise.all([
      firstValueFrom(this.api.get<LookupItem[]>('/systems')),
      firstValueFrom(this.api.get<LookupItem[]>('/genres')),
    ]);
    this.systems.set(sysRes.data);
    this.genres.set(genRes.data);

    const me = this.auth.currentUser();
    if (me?.preferredSystems?.length === 1) {
      this.filterForm.patchValue({ systemId: String(me.preferredSystems[0].id) });
    }
    await this.search();
  }

  async search(): Promise<void> {
    this.loading.set(true);
    try {
      const f = this.filterForm.getRawValue();
      const res = await firstValueFrom(
        this.api.get<Campaign[]>('/campaigns', {
          q: f.q,
          systemId: f.systemId,
          genreId: f.genreId,
          difficulty: f.difficulty,
        })
      );
      this.campaigns.set(res.data);
    } finally {
      this.loading.set(false);
    }
  }

  async clearFilters(): Promise<void> {
    this.filterForm.reset({ q: '', systemId: '', genreId: '', difficulty: '' });
    await this.search();
  }

  async toggleFavorite(c: Campaign): Promise<void> {
    const next = !c.is_favorite;
    if (next) {
      await firstValueFrom(this.api.put(`/campaigns/${c.id}/favorite`));
    } else {
      await firstValueFrom(this.api.delete(`/campaigns/${c.id}/favorite`));
    }
    this.campaigns.update((list) =>
      list.map((item) => (item.id === c.id ? { ...item, is_favorite: next ? 1 : 0 } : item))
    );
  }
}
