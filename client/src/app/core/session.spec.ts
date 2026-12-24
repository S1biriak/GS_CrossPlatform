import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Router } from '@angular/router';
import { API_URL } from './api';
import { Session, SESSION_KEY, authInterceptor } from './session';
const base = window.location.origin + '/api';
const account = { id: 'account-1', login: 'admin', role: 'Admin' as const };
describe('Session and scoped authorization', () => {
  let http: HttpClient, requests: HttpTestingController, session: Session;
  beforeEach(() => {
    sessionStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        { provide: Router, useValue: { url: '/games', navigate: vi.fn().mockResolvedValue(true) } },
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
        { provide: API_URL, useValue: base },
      ],
    });
  });
  function initialize() {
    http = TestBed.inject(HttpClient);
    requests = TestBed.inject(HttpTestingController);
    session = TestBed.inject(Session);
  }
  function login() {
    session.login('admin', ' raw password ').subscribe();
    const req = requests.expectOne(base + '/auth/login');
    expect(req.request.headers.has('Authorization')).toBe(false);
    expect(req.request.body.password).toBe(' raw password ');
    req.flush({
      accessToken: 'opaque-token',
      expiresAt: new Date(Date.now() + 3600000).toISOString(),
      account,
    });
  }
  afterEach(() => {
    session?.clear();
    requests?.verify();
    TestBed.resetTestingModule();
    sessionStorage.clear();
  });
  it('stores only token and expiry, never a password or cached account', () => {
    initialize();
    login();
    const saved = JSON.parse(sessionStorage.getItem(SESSION_KEY)!);
    expect(Object.keys(saved).sort()).toEqual(['accessToken', 'expiresAt']);
    expect(session.isAdmin()).toBe(true);
  });
  it('sends bearer only to the configured API path', () => {
    initialize();
    login();
    for (const url of [
      base + '/games',
      window.location.origin + '/api-other/games',
      'https://other.example/api/games',
    ]) {
      http.get(url).subscribe();
      const req = requests.expectOne(url);
      expect(req.request.headers.get('Authorization')).toBe(
        url === base + '/games' ? 'Bearer opaque-token' : null,
      );
      req.flush([]);
    }
  });
  it('validates a restored token using GET /me', () => {
    sessionStorage.setItem(
      SESSION_KEY,
      JSON.stringify({
        accessToken: 'saved',
        expiresAt: new Date(Date.now() + 60000).toISOString(),
      }),
    );
    initialize();
    expect(session.account()).toBeNull();
    let ok = false;
    session.ensure().subscribe((value) => (ok = value));
    const req = requests.expectOne(base + '/me');
    expect(req.request.headers.get('Authorization')).toBe('Bearer saved');
    req.flush(account);
    expect(ok).toBe(true);
    expect(session.account()?.login).toBe('admin');
  });
  it('discards an expired session without requesting protected data', () => {
    sessionStorage.setItem(
      SESSION_KEY,
      JSON.stringify({ accessToken: 'old', expiresAt: new Date(Date.now() - 1000).toISOString() }),
    );
    initialize();
    let ok = true;
    session.ensure().subscribe((value) => (ok = value));
    expect(ok).toBe(false);
    expect(sessionStorage.getItem(SESSION_KEY)).toBeNull();
  });
  it('clears local account data on protected 401', () => {
    initialize();
    login();
    http.get(base + '/games').subscribe({ error: () => {} });
    requests.expectOne(base + '/games').flush(null, { status: 401, statusText: 'Unauthorized' });
    expect(session.account()).toBeNull();
    expect(session.token()).toBeNull();
  });
  it('keeps the session on 403', () => {
    initialize();
    login();
    http.get(base + '/accounts').subscribe({ error: () => {} });
    requests.expectOne(base + '/accounts').flush(null, { status: 403, statusText: 'Forbidden' });
    expect(session.account()?.id).toBe(account.id);
  });
});
