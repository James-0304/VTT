import { Component, input } from '@angular/core';

@Component({
  selector: 'qb-die-svg',
  standalone: true,
  template: `
    <svg
      [attr.width]="size()"
      [attr.height]="size()"
      viewBox="0 0 32 32"
      fill="none"
      stroke="currentColor"
      stroke-width="1.75"
      stroke-linecap="round"
      stroke-linejoin="round"
      aria-hidden="true"
    >
      @switch (sides()) {
        @case (4) {
          <polygon points="16,4 28,26 4,26" />
          <text x="16" y="22" text-anchor="middle" font-size="8" fill="currentColor" stroke="none" font-family="var(--qb-font-num)">4</text>
        }
        @case (6) {
          <rect x="5" y="5" width="22" height="22" rx="4" />
          <text x="16" y="20" text-anchor="middle" font-size="10" fill="currentColor" stroke="none" font-family="var(--qb-font-num)">6</text>
        }
        @case (8) {
          <polygon points="16,3 28,16 16,29 4,16" />
          <line x1="4" y1="16" x2="28" y2="16" opacity="0.35" />
          <text x="16" y="19" text-anchor="middle" font-size="9" fill="currentColor" stroke="none" font-family="var(--qb-font-num)">8</text>
        }
        @case (10) {
          <polygon points="16,3 27,13 16,29 5,13" />
          <text x="16" y="18" text-anchor="middle" font-size="8.5" fill="currentColor" stroke="none" font-family="var(--qb-font-num)">10</text>
        }
        @case (12) {
          <polygon points="16,3 27,11 23,26 9,26 5,11" />
          <text x="16" y="19" text-anchor="middle" font-size="8.5" fill="currentColor" stroke="none" font-family="var(--qb-font-num)">12</text>
        }
        @case (20) {
          <polygon points="16,3 27,9 27,23 16,29 5,23 5,9" />
          <text x="16" y="19" text-anchor="middle" font-size="8.5" fill="currentColor" stroke="none" font-family="var(--qb-font-num)">20</text>
        }
        @default {
          <circle cx="16" cy="16" r="12" />
          <text x="16" y="19" text-anchor="middle" font-size="7.5" fill="currentColor" stroke="none" font-family="var(--qb-font-num)">%</text>
        }
      }
    </svg>
  `,
})
export class QbDieSvgComponent {
  sides = input<number>(20);
  size = input<number>(24);
}
