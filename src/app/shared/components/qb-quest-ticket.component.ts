import { Component, computed, input, output } from '@angular/core';
import { Quest } from '../../core/models/api.models';
import { QbStatusChipComponent } from './qb-status-chip.component';

const DIFFICULTY_PIPS: Record<string, number> = {
  trivial: 1,
  easy: 2,
  moderate: 3,
  hard: 4,
  deadly: 5,
};

@Component({
  selector: 'qb-quest-ticket',
  standalone: true,
  imports: [QbStatusChipComponent],
  template: `
    <article
      class="qb-quest-ticket"
      tabindex="0"
      role="button"
      (click)="selected.emit(quest())"
      (keydown.enter)="selected.emit(quest())"
      (keydown.space)="$event.preventDefault(); selected.emit(quest())"
    >
      <div class="d-flex align-items-start justify-content-between gap-2 mb-2">
        <qb-status-chip [status]="quest().status" />
        <div class="d-flex align-items-center gap-1" [title]="'Difficulty: ' + quest().difficulty">
          @for (pip of [1, 2, 3, 4, 5]; track pip) {
            <span
              class="rounded-circle d-inline-block"
              style="width: 7px; height: 7px;"
              [style.background]="pip <= difficultyLevel() ? 'var(--qb-flamingo)' : 'var(--qb-line)'"
            ></span>
          }
        </div>
      </div>

      <h3 class="qb-h3 mb-1" style="font-size: 1.05rem;">{{ quest().title }}</h3>
      @if (quest().description) {
        <p class="qb-small mb-3 text-truncate-2" style="color: var(--qb-text-muted);">
          {{ quest().description }}
        </p>
      }

      @if (quest().rewards.length > 0) {
        <div class="d-flex flex-wrap gap-1 mb-3">
          @for (reward of quest().rewards; track reward.id) {
            <span
              class="qb-caption px-2 py-1 rounded qb-mono"
              style="background: rgb(255 184 107 / 0.14); color: var(--qb-amber); border: 1px solid rgb(255 184 107 / 0.4);"
            >
              {{ reward.label || (reward.amount ? reward.amount + ' ' + reward.type : reward.type) }}
            </span>
          }
        </div>
      }

      @if (quest().objectives.length > 0) {
        <div class="mb-2">
          <div class="d-flex justify-content-between qb-caption mb-1" style="color: var(--qb-text-muted);">
            <span>Objectives</span>
            <span class="qb-mono">{{ completedCount() }}/{{ quest().objectives.length }}</span>
          </div>
          <div class="d-flex gap-1">
            @for (obj of quest().objectives; track obj.id) {
              <div
                class="flex-grow-1 rounded"
                style="height: 6px;"
                [style.background]="obj.completed ? statusAccent() : 'var(--qb-line)'"
              ></div>
            }
          </div>
        </div>
      }

      @if (quest().assignments.length > 0) {
        <div class="d-flex align-items-center gap-1 mt-2 pt-2" style="border-top: 1px solid var(--qb-line);">
          @for (a of quest().assignments.slice(0, 4); track a.id) {
            <span
              class="rounded-circle d-inline-flex align-items-center justify-content-center qb-caption"
              style="width: 24px; height: 24px; background: var(--qb-surface-3); color: var(--qb-text); border: 1px solid var(--qb-line);"
              [title]="a.display_name"
            >
              {{ (a.display_name || a.username || '?')[0].toUpperCase() }}
            </span>
          }
          @if (quest().assignments.length > 4) {
            <span class="qb-caption" style="color: var(--qb-text-muted);">
              +{{ quest().assignments.length - 4 }}
            </span>
          }
        </div>
      }
    </article>
  `,
  styles: [
    `
      .text-truncate-2 {
        display: -webkit-box;
        -webkit-line-clamp: 2;
        -webkit-box-orient: vertical;
        overflow: hidden;
      }
    `,
  ],
})
export class QbQuestTicketComponent {
  quest = input.required<Quest>();
  selected = output<Quest>();

  readonly difficultyLevel = computed(() => DIFFICULTY_PIPS[this.quest().difficulty] ?? 3);
  readonly completedCount = computed(
    () => this.quest().objectives.filter((o) => o.completed).length
  );

  readonly statusAccent = computed(() => {
    switch (this.quest().status) {
      case 'available':
        return 'var(--qb-cyan)';
      case 'active':
        return 'var(--qb-amber)';
      case 'completed':
        return 'var(--qb-success)';
      case 'failed':
        return 'var(--qb-danger)';
      default:
        return 'var(--qb-text-muted)';
    }
  });
}
