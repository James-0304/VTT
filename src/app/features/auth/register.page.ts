import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../../core/services/auth.service';
import { ToastService } from '../../core/services/toast.service';
import { QbPanelComponent } from '../../shared/components/qb-panel.component';
import { QbButtonComponent } from '../../shared/components/qb-button.component';

@Component({
  selector: 'app-register-page',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink, QbPanelComponent, QbButtonComponent],
  template: `
    <div class="qb-container py-5" style="max-width: 520px;">
      <qb-panel title="Create your QuestBoard account">
        @if (errorMsg()) {
          <div class="alert alert-danger qb-small py-2" role="alert">{{ errorMsg() }}</div>
        }

        <form [formGroup]="form" (ngSubmit)="submit()" novalidate>
          <div class="mb-3">
            <label class="qb-field-label" for="reg-email">Email</label>
            <input id="reg-email" type="email" class="qb-input" formControlName="email" placeholder="mara@example.com" />
            @if (fieldErrors()['email']) {
              <div class="qb-caption mt-1" style="color: var(--qb-danger);">{{ fieldErrors()['email'] }}</div>
            }
          </div>

          <div class="mb-3">
            <label class="qb-field-label" for="reg-username">Username</label>
            <input id="reg-username" type="text" class="qb-input" formControlName="username" placeholder="mara_vale" />
            @if (fieldErrors()['username']) {
              <div class="qb-caption mt-1" style="color: var(--qb-danger);">{{ fieldErrors()['username'] }}</div>
            }
          </div>

          <div class="mb-3">
            <label class="qb-field-label" for="reg-display">Display name</label>
            <input id="reg-display" type="text" class="qb-input" formControlName="displayName" placeholder="Mara Vale" />
          </div>

          <div class="mb-3">
            <label class="qb-field-label" for="reg-password">Password</label>
            <input id="reg-password" type="password" class="qb-input" formControlName="password" placeholder="At least 10 characters" />
            @if (form.controls.password.touched && form.controls.password.invalid) {
              <div class="qb-caption mt-1" style="color: var(--qb-danger);">Password needs at least 10 characters.</div>
            } @else if (fieldErrors()['password']) {
              <div class="qb-caption mt-1" style="color: var(--qb-danger);">{{ fieldErrors()['password'] }}</div>
            }
          </div>

          <div class="d-flex align-items-center justify-content-between mt-4">
            <qb-button type="submit" variant="primary" [loading]="loading()">
              {{ loading() ? 'Creating account...' : 'Create account' }}
            </qb-button>
            <a routerLink="/login" class="qb-small">Already have an account?</a>
          </div>
        </form>
      </qb-panel>
    </div>
  `,
})
export class RegisterPage {
  private readonly fb = inject(FormBuilder);
  private readonly auth = inject(AuthService);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);

  readonly loading = signal(false);
  readonly errorMsg = signal('');
  readonly fieldErrors = signal<Record<string, string>>({});

  readonly form = this.fb.nonNullable.group({
    email: ['', [Validators.required, Validators.email]],
    username: ['', [Validators.required, Validators.minLength(3), Validators.maxLength(40)]],
    displayName: [''],
    password: ['', [Validators.required, Validators.minLength(10)]],
  });

  async submit(): Promise<void> {
    this.form.markAllAsTouched();
    if (this.form.invalid) return;
    this.loading.set(true);
    this.errorMsg.set('');
    this.fieldErrors.set({});
    try {
      const val = this.form.getRawValue();
      const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
      await this.auth.register({
        email: val.email,
        username: val.username,
        displayName: val.displayName || val.username,
        password: val.password,
        timeZone: tz,
      });
      this.toast.success('Account created', 'Complete your RPG preferences below.');
      await this.router.navigateByUrl('/profile');
    } catch (err: unknown) {
      const e = err as { error?: { error?: { message?: string; fields?: Record<string, string> } } };
      this.errorMsg.set(e?.error?.error?.message || 'Registration failed.');
      this.fieldErrors.set(e?.error?.error?.fields || {});
    } finally {
      this.loading.set(false);
    }
  }
}
