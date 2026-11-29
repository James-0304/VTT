import { Component, inject } from '@angular/core';
import { ToastService } from '../../core/services/toast.service';

@Component({
  selector: 'qb-toast-host',
  standalone: true,
  template: `
    <div
      class="position-fixed bottom-0 end-0 p-3 d-flex flex-column gap-2"
      style="z-index: 1080; max-width: 380px;"
      aria-live="polite"
      aria-atomic="false"
    >
      @for (toast of toastService.toasts(); track toast.id) {
        <div
          class="qb-panel-raised d-flex align-items-start justify-content-between gap-3 py-2 px-3"
          [style.border-color]="
            toast.kind === 'error'
              ? 'var(--qb-danger)'
              : toast.kind === 'success'
              ? 'var(--qb-success)'
              : 'var(--qb-cyan)'
          "
          role="alert"
        >
          <div>
            <div class="fw-semibold qb-small">{{ toast.title }}</div>
            @if (toast.body) {
              <div class="qb-caption" style="color: var(--qb-text-muted);">{{ toast.body }}</div>
            }
          </div>
          <button
            type="button"
            class="btn-close btn-close-white btn-sm"
            aria-label="Dismiss notification"
            (click)="toastService.dismiss(toast.id)"
          ></button>
        </div>
      }
    </div>
  `,
})
export class QbToastHostComponent {
  readonly toastService = inject(ToastService);
}
