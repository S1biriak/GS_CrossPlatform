import { computed, inject, Injectable, signal } from '@angular/core';
import { HttpClient, HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { CanActivateFn, Router } from '@angular/router';
import { catchError, finalize, map, Observable, of, shareReplay, tap, throwError } from 'rxjs';
import { Account, LoginResponse } from './models';
import { API_URL } from './api';

export const SESSION_KEY = 'secret-santa-session';
export function safeReturnUrl(url: string | null): string {
  if (
    !url ||
    !url.startsWith('/') ||
    url.startsWith('//') ||
    url.includes('\\') ||
    /^\/login(?:[/?#]|$)/.test(url)
  )
    return '/games';
  return url;
}
@Injectable({ providedIn: 'root' })
export class Session {
  private readonly http = inject(HttpClient);
  private readonly base = inject(API_URL);
  private readonly router = inject(Router);
  readonly account = signal<Account | null>(null);
  readonly isAdmin = computed(() => this.account()?.role === 'Admin');
  private accessToken: string | null = null;
  private expiresAt = 0;
  private expiryTimer?: ReturnType<typeof setTimeout>;
  private restoring?: Observable<boolean>;
  constructor() {
    try {
      const saved = JSON.parse(sessionStorage.getItem(SESSION_KEY) || 'null');
      if (
        saved &&
        typeof saved.accessToken === 'string' &&
        Number.isFinite(Date.parse(saved.expiresAt)) &&
        Date.parse(saved.expiresAt) > Date.now()
      ) {
        this.accessToken = saved.accessToken;
        this.expiresAt = Date.parse(saved.expiresAt);
        this.scheduleExpiry();
      } else sessionStorage.removeItem(SESSION_KEY);
    } catch {
      sessionStorage.removeItem(SESSION_KEY);
    }
  }
  token(): string | null {
    return this.expiresAt > Date.now() ? this.accessToken : null;
  }
  login(login: string, password: string) {
    return this.http.post<LoginResponse>(`${this.base}/auth/login`, { login, password }).pipe(
      tap((response) => {
        this.accessToken = response.accessToken;
        this.expiresAt = Date.parse(response.expiresAt);
        sessionStorage.setItem(
          SESSION_KEY,
          JSON.stringify({ accessToken: response.accessToken, expiresAt: response.expiresAt }),
        );
        this.account.set(response.account);
        this.scheduleExpiry();
      }),
    );
  }
  ensure(): Observable<boolean> {
    if (!this.token()) {
      this.clear();
      return of(false);
    }
    if (this.account()) return of(true);
    if (!this.restoring)
      this.restoring = this.http.get<Account>(`${this.base}/me`).pipe(
        tap((account) => this.account.set(account)),
        map(() => true),
        catchError(() => {
          this.clear();
          return of(false);
        }),
        finalize(() => (this.restoring = undefined)),
        shareReplay({ bufferSize: 1, refCount: true }),
      );
    return this.restoring;
  }
  clear() {
    this.accessToken = null;
    this.expiresAt = 0;
    this.account.set(null);
    clearTimeout(this.expiryTimer);
    sessionStorage.removeItem(SESSION_KEY);
  }
  logout(expired = false) {
    const returnUrl = safeReturnUrl(this.router.url);
    this.clear();
    void this.router.navigate(['/login'], {
      queryParams: expired ? { expired: '1', returnUrl } : {},
    });
  }
  private scheduleExpiry() {
    clearTimeout(this.expiryTimer);
    this.expiryTimer = setTimeout(
      () => this.logout(true),
      Math.max(0, Math.min(this.expiresAt - Date.now(), 2147483647)),
    );
  }
}
export const authInterceptor: HttpInterceptorFn = (request, next) => {
  const base = inject(API_URL);
  const session = inject(Session);
  const url = new URL(request.url, window.location.origin).href;
  const isApi = url.startsWith(`${base}/`);
  const isLogin = url === `${base}/auth/login`;
  const token = session.token();
  if (isApi && !isLogin && token)
    request = request.clone({ setHeaders: { Authorization: `Bearer ${token}` } });
  return next(request).pipe(
    catchError((error: HttpErrorResponse) => {
      if (isApi && !isLogin && error.status === 401) session.logout(true);
      return throwError(() => error);
    }),
  );
};
export const authGuard: CanActivateFn = (_route, state) => {
  const session = inject(Session),
    router = inject(Router);
  return session
    .ensure()
    .pipe(
      map(
        (ok) =>
          ok ||
          router.createUrlTree(['/login'], {
            queryParams: { returnUrl: safeReturnUrl(state.url) },
          }),
      ),
    );
};
export const adminGuard: CanActivateFn = () => {
  const session = inject(Session),
    router = inject(Router);
  return session
    .ensure()
    .pipe(map((ok) => (ok && session.isAdmin()) || router.createUrlTree(['/forbidden'])));
};
