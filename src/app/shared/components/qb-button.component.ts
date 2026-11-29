import { Component, input, output } from '@angular/core';

@Component({
  selector: 'qb-button',
  standalone: true,
  template: `
    <button
      [type]="type()"
      class="qb-btn"
      [class.qb-btn-primary]="variant() === 'primary'"
      [class.qb-btn-secondary]="variant() === 'secondary'"
      [class.qb-btn-gm]="variant() === 'gm'"
      [class.qb-btn-quiet]="variant() === 'quiet'"
      [class.qb-btn-danger]="variant() === 'danger'"
      [disabled]="disabled() || loading()"
      [attr.aria-disabled]="disabled() || loading() ? 'true' : null"
      [title]="disabledReason() || null"
      (click)="clicked.emit($event)"
    >
      <ng-content />
    </button>
  `,
})
export class QbButtonComponent {
  variant = input<'primary' | 'secondary' | 'gm' | 'quiet' | 'danger'>('primary');
  type = input<'button' | 'submit' | 'reset'>('button');
  disabled = input<boolean>(false);
  loading = input<boolean>(false);
  disabledReason = input<string>('');
  clicked = output<MouseEvent>();
}
