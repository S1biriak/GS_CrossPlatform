import { Component, DestroyRef, inject, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { finalize } from 'rxjs';
import { Session, safeReturnUrl } from '../core/session';
import { applyServerErrors, fieldError, nonBlank } from '../core/validation';
import { UI } from '../shared/ui';

@Component({
  imports: [...UI, ReactiveFormsModule],
  template: `<div class="login-layout">
    <section class="login-intro">
      <span class="eyebrow">МАЛЕНЬКАЯ ТАЙНА. БОЛЬШАЯ РАДОСТЬ.</span>
      <h1>Хорошие подарки<br />начинаются<br /><em>с внимания.</em></h1>
      <p>Соберите друзей, поделитесь пожеланиями и узнайте, кому вы подарите немного волшебства.</p>
      <div class="gift-art" aria-hidden="true">
        <svg viewBox="0 0 360 260">
          <circle cx="180" cy="135" r="100" fill="#e4ecdf" />
          <path
            d="M65 71l3 11 11 3-11 3-3 11-3-11-11-3 11-3zM291 171l3 10 10 3-10 3-3 10-3-10-10-3 10-3z"
            fill="#c79154"
          />
          <g transform="rotate(-8 180 140)">
            <rect x="110" y="121" width="143" height="104" rx="8" fill="#1e5945" />
            <rect x="98" y="100" width="167" height="36" rx="6" fill="#2f7056" />
            <path d="M181 103v122" stroke="#e7be80" stroke-width="24" />
            <path
              d="M180 104c-90-4-75-87-32-53 20 16 32 53 32 53s18-41 38-48c49-18 51 59-38 48"
              fill="none"
              stroke="#d7a665"
              stroke-width="15"
              stroke-linejoin="round"
            />
          </g>
          <path
            d="M78 207l-12 11m219-156 10-13m-7 54 16 2"
            stroke="#a8bba4"
            stroke-width="3"
            stroke-linecap="round"
          />
        </svg>
      </div>
      <span class="intro-note">Пусть каждый почувствует себя особенным</span>
    </section>
    <section class="login-panel">
      <span class="eyebrow">С ВОЗВРАЩЕНИЕМ</span>
      <h2>Войти в свой аккаунт</h2>
      <p class="muted">Ваш следующий сюрприз уже близко.</p>
      @if (expired) {
        <p class="notice" role="status">Сессия истекла. Войдите снова.</p>
      }
      <form [formGroup]="form" (ngSubmit)="submit()" novalidate class="record-form">
        <mat-form-field appearance="outline"
          ><mat-label>Логин</mat-label
          ><input
            matInput
            formControlName="login"
            autocomplete="username"
            maxlength="80"
          /><mat-error>{{ fieldError(form.controls.login) }}</mat-error></mat-form-field
        >
        <mat-form-field appearance="outline"
          ><mat-label>Пароль</mat-label
          ><input
            matInput
            formControlName="password"
            [type]="visible() ? 'text' : 'password'"
            autocomplete="current-password"
            maxlength="128"
          /><button
            mat-button
            matSuffix
            type="button"
            (click)="visible.set(!visible())"
            [attr.aria-label]="visible() ? 'Скрыть пароль' : 'Показать пароль'"
          >
            {{ visible() ? 'Скрыть' : 'Показать' }}</button
          ><mat-error>{{ fieldError(form.controls.password) }}</mat-error></mat-form-field
        >
        @if (error()) {
          <p class="form-error" role="alert">{{ error() }}</p>
        }
        <button mat-flat-button type="submit" class="login-submit" [disabled]="busy()">
          {{ busy() ? 'Входим…' : 'Войти' }} <span aria-hidden="true">↗</span>
        </button>
      </form>
      <p class="login-help">Нет аккаунта? Попросите организатора создать его для вас.</p>
    </section>
  </div>`,
})
export class LoginPage {
  private readonly session = inject(Session);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly destroy = inject(DestroyRef);
  readonly visible = signal(false);
  readonly busy = signal(false);
  readonly error = signal('');
  readonly fieldError = fieldError;
  readonly expired = this.route.snapshot.queryParamMap.has('expired');
  readonly form = new FormGroup({
    login: new FormControl('', {
      nonNullable: true,
      validators: [nonBlank, Validators.maxLength(80)],
    }),
    password: new FormControl('', {
      nonNullable: true,
      validators: [nonBlank, Validators.maxLength(128)],
    }),
  });
  constructor() {
    this.session
      .ensure()
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe((ok) => {
        if (ok)
          void this.router.navigateByUrl(
            safeReturnUrl(this.route.snapshot.queryParamMap.get('returnUrl')),
          );
      });
  }
  submit() {
    if (this.busy()) return;
    this.form.markAllAsTouched();
    if (this.form.invalid) return;
    this.busy.set(true);
    this.error.set('');
    const { login, password } = this.form.getRawValue();
    this.session
      .login(login.trim(), password)
      .pipe(
        takeUntilDestroyed(this.destroy),
        finalize(() => this.busy.set(false)),
      )
      .subscribe({
        next: () => {
          this.form.controls.password.reset('');
          void this.router.navigateByUrl(
            safeReturnUrl(this.route.snapshot.queryParamMap.get('returnUrl')),
          );
        },
        error: (e) =>
          this.error.set(
            e.status === 401 ? 'Неверный логин или пароль' : applyServerErrors(this.form, e),
          ),
      });
  }
}
