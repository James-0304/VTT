import { Component, computed, input } from '@angular/core';
import { QbIconComponent, QbIconName } from './qb-icon.component';

interface ChipStyle {
  color: string;
  bg: string;
  icon: QbIconName;
  label: string;
}

const CHIP_MAP: Record<string, ChipStyle> = {
  draft: { color: 'var(--qb-text-muted)', bg: 'rgb(168 176 214 / 0.16)', icon: 'file-pen', label: 'Draft' },
  available: { color: 'var(--qb-cyan)', bg: 'rgb(0 240 255 / 0.16)', icon: 'scroll', label: 'Available' },
  active: { color: 'var(--qb-amber)', bg: 'rgb(255 184 107 / 0.16)', icon: 'swords', label: 'Active' },
  completed: { color: 'var(--qb-success)', bg: 'rgb(61 255 162 / 0.16)', icon: 'circle-check', label: 'Completed' },
  failed: { color: 'var(--qb-danger)', bg: 'rgb(255 75 75 / 0.16)', icon: 'circle-x', label: 'Failed' },
  expired: { color: 'var(--qb-text-faint)', bg: 'rgb(124 133 179 / 0.16)', icon: 'hourglass', label: 'Expired' },
  recruiting: { color: 'var(--qb-cyan)', bg: 'rgb(0 240 255 / 0.16)', icon: 'sparkles', label: 'Recruiting' },
  paused: { color: 'var(--qb-amber)', bg: 'rgb(255 184 107 / 0.16)', icon: 'hourglass', label: 'Paused' },
  archived: { color: 'var(--qb-text-faint)', bg: 'rgb(124 133 179 / 0.16)', icon: 'file-pen', label: 'Archived' },
  pending: { color: 'var(--qb-amber)', bg: 'rgb(255 184 107 / 0.16)', icon: 'hourglass', label: 'Pending' },
  approved: { color: 'var(--qb-success)', bg: 'rgb(61 255 162 / 0.16)', icon: 'circle-check', label: 'Approved' },
  rejected: { color: 'var(--qb-danger)', bg: 'rgb(255 75 75 / 0.16)', icon: 'circle-x', label: 'Rejected' },
  waitlisted: { color: 'var(--qb-violet)', bg: 'rgb(188 111 255 / 0.16)', icon: 'hourglass', label: 'Waitlisted' },
  revision_requested: { color: 'var(--qb-amber)', bg: 'rgb(255 184 107 / 0.16)', icon: 'file-pen', label: 'Revision requested' },
  live: { color: 'var(--qb-cyan)', bg: 'rgb(0 240 255 / 0.16)', icon: 'dices', label: 'Live' },
  scheduled: { color: 'var(--qb-cyan)', bg: 'rgb(0 240 255 / 0.16)', icon: 'calendar', label: 'Scheduled' },
  ended: { color: 'var(--qb-success)', bg: 'rgb(61 255 162 / 0.16)', icon: 'circle-check', label: 'Ended' },
  cancelled: { color: 'var(--qb-danger)', bg: 'rgb(255 75 75 / 0.16)', icon: 'circle-x', label: 'Cancelled' },
};

@Component({
  selector: 'qb-status-chip',
  standalone: true,
  imports: [QbIconComponent],
  template: `
    <span
      class="d-inline-flex align-items-center gap-1 px-2 rounded-pill qb-caption"
      style="height: 24px; border: 1px solid;"
      [style.color]="cfg().color"
      [style.background]="cfg().bg"
      [style.border-color]="cfg().color"
    >
      <qb-icon [name]="cfg().icon" [size]="14" />
      <span>{{ customLabel() || cfg().label }}</span>
    </span>
  `,
})
export class QbStatusChipComponent {
  status = input.required<string>();
  customLabel = input<string>('');

  readonly cfg = computed<ChipStyle>(() => {
    const key = (this.status() || 'draft').toLowerCase();
    return (
      CHIP_MAP[key] ?? {
        color: 'var(--qb-text-muted)',
        bg: 'rgb(168 176 214 / 0.16)',
        icon: 'scroll',
        label: this.status(),
      }
    );
  });
}
