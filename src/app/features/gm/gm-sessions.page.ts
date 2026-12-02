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

function toLocalInputValue(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

@Component({
  selector: 'app-gm-sessions-page',
  standalone: true,
  imports: [DatePipe, ReactiveFormsModule, RouterLink, QbPanelComponent, QbButtonComponent, QbStatusChipComponent],
  template: `
    <div class="d-flex flex-wrap justify-content-between align-items-center gap-3 mb-4">
      <h1 class="qb-h1 mb-0">Sessions &amp; Game Rooms</h1>
      @if (campaigns().length > 0) {
        <select class="qb-input" style="max-width: 280px;" [value]="campaignId()" (change)="onCampaignChange($event)">
          @for (c of campaigns(); track c.id) {
            <option [value]="c.id">{{ c.title }}</option>
          }
        </select>
      }
    </div>

    @if (!loading() && campaigns().length === 0) {
      <qb-panel class="d-block mb-4">
        <p class="qb-small mb-2" style="color: var(--qb-text-muted);">
          You need at least one campaign before you can schedule a session.
        </p>
        <a routerLink="/gm/campaigns" class="qb-btn qb-btn-gm">Create a campaign</a>
      </qb-panel>
    } @else {
      <qb-panel title="Schedule session" class="d-block mb-4">
        @if (errorMsg()) {
          <div class="alert alert-danger qb-small py-2 mb-3" role="alert">{{ errorMsg() }}</div>
        }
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
            <qb-button type="submit" variant="gm" [loading]="submitting()">
              {{ submitting() ? 'Scheduling...' : 'Schedule session' }}
            </qb-button>
          </div>
        </form>
      </qb-panel>
    }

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
  readonly loading = signal(true);
  readonly submitting = signal(false);
  readonly errorMsg = signal('');

  readonly form = this.fb.nonNullable.group({
    title: ['', Validators.required],
    startsAtLocal: ['', Validators.required],
    endsAtLocal: ['', Validators.required],
  });

  async ngOnInit(): Promise<void> {
    this.setDefaultWindow();
    try {
      const res = await firstValueFrom(this.api.get<Campaign[]>('/me/campaigns', { role: 'owner' }));
      this.campaigns.set(res.data);
      if (res.data[0]) {
        this.campaignId.set(res.data[0].id);
        await this.load();
      }
    } finally {
      this.loading.set(false);
    }
  }

  private setDefaultWindow(): void {
    const start = new Date();
    start.setMinutes(0, 0, 0);
    start.setHours(start.getHours() + 2);
    const end = new Date(start.getTime() + 2 * 3600 * 1000);
    this.form.patchValue({
      startsAtLocal: toLocalInputValue(start),
      endsAtLocal: toLocalInputValue(end),
    });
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
    this.errorMsg.set('');
    if (!this.campaignId()) {
      this.errorMsg.set('Select or create a campaign first.');
      return;
    }
    if (this.form.invalid) {
      this.errorMsg.set('Please enter a session title, start time, and end time.');
      return;
    }
    const v = this.form.getRawValue();
    const start = new Date(v.startsAtLocal);
    const end = new Date(v.endsAtLocal);
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
      this.errorMsg.set('Invalid start or end date/time.');
      return;
    }
    if (end <= start) {
      this.errorMsg.set('End time must be after start time.');
      return;
    }

    this.submitting.set(true);
    try {
      await firstValueFrom(
        this.api.post(`/campaigns/${this.campaignId()}/sessions`, {
          title: v.title.trim(),
          startsAt: start.toISOString(),
          endsAt: end.toISOString(),
        })
      );
      this.form.patchValue({ title: '' });
      this.toast.success('Session scheduled');
      await this.load();
    } catch (err: unknown) {
      const e = err as { error?: { error?: { message?: string } }; message?: string };
      const msg = e?.error?.error?.message || e?.message || 'Could not schedule session.';
      this.errorMsg.set(msg);
      this.toast.error('Schedule failed', msg);
    } finally {
      this.submitting.set(false);
    }
  }

  async control(id: number, action: 'start' | 'pause' | 'resume' | 'end'): Promise<void> {
    try {
      await firstValueFrom(this.api.post(`/sessions/${id}/${action}`));
      this.toast.success(`Session ${action}ed`);
      await this.load();
    } catch (err: unknown) {
      const e = err as { error?: { error?: { message?: string } }; message?: string };
      this.toast.error('Session action failed', e?.error?.error?.message || e?.message);
    }
  }
}
