import { Component, OnInit, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { ApiService } from '../../core/services/api.service';
import { ToastService } from '../../core/services/toast.service';
import { Campaign, GameSession } from '../../core/models/api.models';
import { QbPanelComponent } from '../../shared/components/qb-panel.component';
import { QbButtonComponent } from '../../shared/components/qb-button.component';
import { QbStatusChipComponent } from '../../shared/components/qb-status-chip.component';

@Component({
  selector: 'app-gm-sessions-page',
  standalone: true,
  imports: [DatePipe, ReactiveFormsModule, RouterLink, QbPanelComponent, QbButtonComponent, QbStatusChipComponent],
  template: `
    <div class="d-flex flex-wrap justify-content-between align-items-center gap-3 mb-4">
      <h1 class="qb-h1 mb-0">Sessions &amp; Game Rooms</h1>
      <select class="qb-input" style="max-width: 280px;" [value]="campaignId()" (change)="onCampaignChange($event)">
        @for (c of campaigns(); track c.id) {
          <option [value]="c.id">{{ c.title }}</option>
        }
      </select>
    </div>

    <qb-panel title="Schedule session" class="d-block mb-4">
      <form [formGroup]="form" (ngSubmit)="createSession()" class="row g-3">
        <div class="col-md-4">
          <label class="qb-field-label" for="ses-title">Title</label>
          <input id="ses-title" class="qb-input" formControlName="title" placeholder="Session 2: The Velvet Arcade" />
        </div>
        <div class="col-md-4">
          <label class="qb-field-label" for="ses-start">Starts (local)</label>
          <input id="ses-start" type="datetime-local" class="qb-input" formControlName="startsAtLocal" />
        </div>
        <div class="col-md-4">
          <label class="qb-field-label" for="ses-end">Ends (local)</label>
          <input id="ses-end" type="datetime-local" class="qb-input" formControlName="endsAtLocal" />
        </div>
        <div class="col-12">
          <qb-button type="submit" variant="gm">Schedule session</qb-button>
        </div>
      </form>
    </qb-panel>

    <div class="d-flex flex-column gap-3">
      @for (s of sessions(); track s.id) {
        <qb-panel>
          <div class="d-flex flex-wrap justify-content-between align-items-center gap-3">
            <div>
              <qb-status-chip [status]="s.status" />
              <h2 class="qb-h3 mt-2 mb-1">{{ s.title }}</h2>
              <div class="qb-small qb-mono" style="color: var(--qb-text-muted);">
                {{ s.starts_at | date: 'medium' }}
              </div>
            </div>
            <div class="d-flex flex-wrap gap-2">
              @if (s.status === 'scheduled') {
                <qb-button variant="gm" (clicked)="control(s.id, 'start')">Start session</qb-button>
              }
              <a [routerLink]="['/room', s.id]" class="qb-btn qb-btn-primary">Enter room</a>
            </div>
          </div>
        </qb-panel>
      }
    </div>
  `,
})
export class GmSessionsPage implements OnInit {
  private readonly api = inject(ApiService);
  private readonly fb = inject(FormBuilder);
  private readonly toast = inject(ToastService);

  readonly campaigns = signal<Campaign[]>([]);
  readonly campaignId = signal(0);
  readonly sessions = signal<GameSession[]>([]);

  readonly form = this.fb.nonNullable.group({
    title: ['', Validators.required],
    startsAtLocal: ['', Validators.required],
    endsAtLocal: ['', Validators.required],
  });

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
    const res = await firstValueFrom(this.api.get<GameSession[]>(`/campaigns/${cid}/sessions`));
    this.sessions.set(res.data);
  }

  async createSession(): Promise<void> {
    if (this.form.invalid) return;
    const v = this.form.getRawValue();
    await firstValueFrom(
      this.api.post(`/campaigns/${this.campaignId()}/sessions`, {
        title: v.title,
        startsAt: new Date(v.startsAtLocal).toISOString(),
        endsAt: new Date(v.endsAtLocal).toISOString(),
      })
    );
    this.form.patchValue({ title: '' });
    this.toast.success('Session scheduled');
    await this.load();
  }

  async control(id: number, action: 'start' | 'pause' | 'resume' | 'end'): Promise<void> {
    await firstValueFrom(this.api.post(`/sessions/${id}/${action}`));
    this.toast.success(`Session ${action}ed`);
    await this.load();
  }
}
