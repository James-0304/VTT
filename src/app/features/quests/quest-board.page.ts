import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { ApiService } from '../../core/services/api.service';
import { Campaign, Quest, QuestStatus } from '../../core/models/api.models';
import { QbQuestTicketComponent } from '../../shared/components/qb-quest-ticket.component';
import { QbStatusChipComponent } from '../../shared/components/qb-status-chip.component';
import { QbEmptyStateComponent } from '../../shared/components/qb-empty-state.component';
import { QbPanelComponent } from '../../shared/components/qb-panel.component';

const BOARD_COLUMNS: Array<{ status: QuestStatus; label: string }> = [
  { status: 'available', label: 'Available' },
  { status: 'active', label: 'Active' },
  { status: 'completed', label: 'Completed' },
  { status: 'failed', label: 'Failed' },
];

@Component({
  selector: 'app-quest-board-page',
  standalone: true,
  imports: [RouterLink, QbQuestTicketComponent, QbStatusChipComponent, QbEmptyStateComponent, QbPanelComponent],
  template: `
    <div class="qb-container py-4">
      <div class="d-flex flex-wrap align-items-end justify-content-between gap-3 mb-4">
        <div>
          <h1 class="qb-display-xl qb-sign-title mb-2">Quest Board</h1>
          @if (campaign()) {
            <div class="qb-small" style="color: var(--qb-text-muted);">
              Campaign: <strong style="color: var(--qb-text);">{{ campaign()!.title }}</strong>
            </div>
          }
        </div>
        <div class="d-flex gap-2">
          @if (campaign()?.isOwner) {
            <a routerLink="/gm/quests" class="qb-btn qb-btn-gm">Manage quests</a>
          }
          <a [routerLink]="['/discover', campaignId()]" class="qb-btn qb-btn-secondary">Campaign details</a>
        </div>
      </div>

      @if (loading()) {
        <div class="qb-panel">Loading Quest Board...</div>
      } @else if (quests().length === 0) {
        <qb-empty-state
          title="No quests posted yet"
          [message]="emptyMessage()"
        />
      } @else {
        <!-- Mobile status tabs -->
        <div class="d-flex d-lg-none flex-wrap gap-2 mb-3">
          @for (col of columns; track col.status) {
            <button
              type="button"
              class="qb-btn qb-small py-1 px-3"
              [class.qb-btn-primary]="mobileTab() === col.status"
              [class.qb-btn-secondary]="mobileTab() !== col.status"
              (click)="mobileTab.set(col.status)"
            >
              {{ col.label }} ({{ byStatus(col.status).length }})
            </button>
          }
        </div>

        <div class="row g-3">
          @for (col of columns; track col.status) {
            <div
              class="col-lg-3"
              [class.d-none]="mobileTab() !== col.status"
              [class.d-lg-block]="true"
            >
              <div class="qb-panel h-100 p-3">
                <div class="d-flex align-items-center justify-content-between mb-3">
                  <h2 class="qb-h3 mb-0" style="font-size: 1rem;">{{ col.label }}</h2>
                  <span class="qb-mono qb-caption" style="color: var(--qb-text-muted);">
                    {{ byStatus(col.status).length }}
                  </span>
                </div>
                <div class="d-flex flex-column gap-3">
                  @for (q of byStatus(col.status); track q.id) {
                    <qb-quest-ticket [quest]="q" (selected)="selectedQuest.set($event)" />
                  }
                </div>
              </div>
            </div>
          }
        </div>
      }

      @if (selectedQuest(); as q) {
        <div
          class="position-fixed top-0 end-0 h-100 p-4 overflow-auto"
          style="width: min(440px, 100vw); background: var(--qb-surface-1); border-left: 1px solid var(--qb-line); z-index: 1060; box-shadow: var(--qb-shadow-raised);"
          role="dialog"
          aria-modal="true"
        >
          <div class="d-flex justify-content-between align-items-start gap-2 mb-3">
            <qb-status-chip [status]="q.status" />
            <button type="button" class="qb-btn qb-btn-secondary py-1 px-2" (click)="selectedQuest.set(null)">Close</button>
          </div>
          <h2 class="qb-h2 mb-2">{{ q.title }}</h2>
          <p class="qb-small mb-3" style="color: var(--qb-text-muted);">{{ q.description }}</p>

          @if (q.objectives.length > 0) {
            <qb-panel title="Objectives" class="d-block mb-3">
              <ul class="list-unstyled mb-0 d-flex flex-column gap-2">
                @for (obj of q.objectives; track obj.id) {
                  <li class="d-flex align-items-start gap-2 qb-small">
                    <span
                      class="qb-mono"
                      [style.color]="obj.completed ? 'var(--qb-success)' : 'var(--qb-text-muted)'"
                    >
                      {{ obj.completed ? '[x]' : '[ ]' }}
                    </span>
                    <span [style.text-decoration]="obj.completed ? 'line-through' : 'none'">
                      {{ obj.description }}
                    </span>
                  </li>
                }
              </ul>
            </qb-panel>
          }

          @if (q.rewards.length > 0) {
            <qb-panel title="Rewards">
              <div class="d-flex flex-wrap gap-2">
                @for (r of q.rewards; track r.id) {
                  <span class="px-2 py-1 rounded qb-mono qb-small" style="background: var(--qb-surface-2); color: var(--qb-amber); border: 1px solid var(--qb-amber);">
                    {{ r.label || (r.amount + ' ' + r.type) }}
                  </span>
                }
              </div>
            </qb-panel>
          }
        </div>
      }
    </div>
  `,
})
export class QuestBoardPage implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly api = inject(ApiService);

  readonly columns = BOARD_COLUMNS;
  readonly campaignId = signal(0);
  readonly campaign = signal<Campaign | null>(null);
  readonly quests = signal<Quest[]>([]);
  readonly selectedQuest = signal<Quest | null>(null);
  readonly mobileTab = signal<QuestStatus>('available');
  readonly loading = signal(true);

  readonly emptyMessage = computed(() =>
    this.campaign()?.isOwner
      ? 'No quests yet. Create one and assign it to your party.'
      : "Your Game Master hasn't posted a quest yet. You'll be notified when one appears."
  );

  readonly byStatusMap = computed(() => {
    const map: Record<string, Quest[]> = { available: [], active: [], completed: [], failed: [] };
    for (const q of this.quests()) {
      if (map[q.status]) map[q.status].push(q);
    }
    return map;
  });

  byStatus(status: QuestStatus): Quest[] {
    return this.byStatusMap()[status] ?? [];
  }

  async ngOnInit(): Promise<void> {
    const id = Number(this.route.snapshot.paramMap.get('id'));
    this.campaignId.set(id);
    this.loading.set(true);
    try {
      const [cRes, qRes] = await Promise.all([
        firstValueFrom(this.api.get<Campaign>(`/campaigns/${id}`)),
        firstValueFrom(this.api.get<Quest[]>(`/campaigns/${id}/quests`)),
      ]);
      this.campaign.set(cRes.data);
      this.quests.set(qRes.data);
    } finally {
      this.loading.set(false);
    }
  }
}
