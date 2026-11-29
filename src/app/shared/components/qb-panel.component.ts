import { Component, input } from '@angular/core';

@Component({
  selector: 'qb-panel',
  standalone: true,
  template: `
    <section [class]="raised() ? 'qb-panel-raised' : 'qb-panel'">
      @if (title()) {
        <div class="d-flex align-items-center justify-content-between gap-3 mb-3">
          <h3 class="qb-h3 mb-0">{{ title() }}</h3>
          <ng-content select="[panel-actions]" />
        </div>
      }
      <ng-content />
    </section>
  `,
})
export class QbPanelComponent {
  title = input<string>('');
  raised = input<boolean>(false);
}
