import { Component, input } from '@angular/core';

@Component({
  selector: 'qb-live-dot',
  standalone: true,
  template: `
    <span class="qb-live-badge" role="status">
      <span class="qb-live-dot" aria-hidden="true"></span>
      <span>{{ label() }}</span>
    </span>
  `,
})
export class QbLiveDotComponent {
  label = input<string>('Live');
}
