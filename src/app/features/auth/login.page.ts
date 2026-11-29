import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { AuthService } from '../../core/services/auth.service';
import { ApiService } from '../../core/services/api.service';
import { ToastService } from '../../core/services/toast.service';
import { QbPanelComponent } from '../../shared/components/qb-panel.component';
import { QbButtonComponent } from '../../shared/components/qb-button.component';

@Component({
  selector: 'app-login-page',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink, QbPanelComponent, QbButtonComponent],
  template: `
    <div class="qb-container py-5" style="max-width: 480px;">
      <qb-panel title="Log in to QuestBoard">
        @if (errorMsg()) {
          <div class="alert alert-danger qb-small py-2" role="alert">{{ errorMsg() }}</div>
        }

        <form [formGroup]="form" (ngSubmit)="submit()" novalidate>
          <div class="mb-3">
            <label class="qb-field-label" for="login-identifier">Email or username</label>
            <input
              id="login-identifier"
              type="text"
              class="qb-input"
              formControlName="identifier"
              placeholder="gm@questboard.local"
              autocomplete="username"
            />
          </div>

          <div class="mb-3">
            <label class="qb-field-label" for="login-password">Password</label>
            <input
              id="login-password"
              type="password"
              class="qb-input"
              formControlName="password"
              placeholder="Enter your password"
              autocomplete="current-password"
            />
          </div>

          <div class="d-flex align-items-center justify-content-between gap-2 mt-4">
            <qb-button type="submit" variant="primary" [loading]="loading()">
              {{ loading() ? 'Signing in...' : 'Log in' }}
            </qb-button>
            <button type="button" class="qb-btn qb-btn-quiet" (click)="showReset.set(!showReset())">
              Forgot password?
            </button>
          </div>
        </form>

        @if (showReset()) {
          <hr class="my-4" style="border-color: var(--qb-line);" />
          <form [formGroup]="forgotForm" (ngSubmit)="requestReset()">
            <label class="qb-field-label" for="forgot-email">Reset email</label>
            <div class="d-flex gap-2">
              <input
                id="forgot-email"
                type="email"
                class="qb-input"
                formControlName="email"
                placeholder="you@example.com"
              />
              <qb-button type="submit" variant="secondary">Send link</qb-button>
            </div>
          </form>
        }

        <div class="mt-4 pt-3 qb-small" style="border-top: 1px solid var(--qb-line); color: var(--qb-text-muted);">
          <div>Demo accounts (seeded): <code class="qb-mono">gm&#64;questboard.local</code> / <code class="qb-mono">player&#64;questboard.local</code> (password: <code class="qb-mono">QuestBoard123!</code>)</div>
          <div class="mt-2">New here? <a routerLink="/register">Create an account</a></div>
        </div>
      </qb-panel>
    </div>
  `,
})
export class LoginPage {
  private readonly fb = inject(FormBuilder);
  private readonly auth = inject(AuthService);
  private readonly api = inject(ApiService);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);

  readonly loading = signal(false);
  readonly errorMsg = signal('');
  readonly showReset = signal(false);

  readonly form = this.fb.nonNullable.group({
    identifier: ['', [Validators.required]],
    password: ['', [Validators.required]],
  });

  readonly forgotForm = this.fb.nonNullable.group({
    email: ['', [Validators.required, Validators.email]],
  });

  async submit(): Promise<void> {
    if (this.form.invalid) {
      this.errorMsg.set('Enter your email or username and password.');
      return;
    }
    this.loading.set(true);
    this.errorMsg.set('');
    try {
      const { identifier, password } = this.form.getRawValue();
      await this.auth.login(identifier, password);
      this.toast.success('Signed in');
      await this.router.navigateByUrl('/discover');
    } catch (err: unknown) {
      const e = err as { status?: number; error?: { error?: { message?: string } } };
      if (e?.status === 0) {
        this.errorMsg.set('Cannot reach the API server at http://localhost:3000. Make sure the backend is running.');
      } else {
        this.errorMsg.set(e?.error?.error?.message || 'Could not sign in. Check your credentials.');
      }
    } finally {
      this.loading.set(false);
    }
  }

  async requestReset(): Promise<void> {
    if (this.forgotForm.invalid) return;
    await firstValueFrom(
      this.api.post('/auth/forgot-password', this.forgotForm.getRawValue())
    );
    this.toast.info('Reset requested', 'If an account matches that email, a reset link was sent.');
    this.showReset.set(false);
  }
}
