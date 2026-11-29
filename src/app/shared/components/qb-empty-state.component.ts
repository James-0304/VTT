import { Component, input, output } from '@angular/core';
import { QbButtonComponent } from './qb-button.component';

@Component({
  selector: 'qb-empty-state',
  standalone: true,
  imports: [QbButtonComponent],
  template: `
    <div class="qb-panel text-center py-5 px-4">
      <h3 class="qb-h3 mb-2">{{ title() }}</h3>
      <p class="qb-small mb-3 mx-auto" style="color: var(--qb-text-muted); max-width: 48ch;">
        {{ message() }}
      </p>
      @if (actionLabel()) {
        <qb-button [variant]="actionVariant()" (clicked)="action.emit()">
          {{ actionLabel() }}
        </qb-button>
      }
    </div>
  `,
})
export class QbEmptyStateComponent {
  title = input<string>('Nothing here yet');
  message = input.required<string>();
  actionLabel = input<string>('');
  actionVariant = input<'primary' | 'secondary' | 'gm'>('primary');
  action = output<void>();
}
