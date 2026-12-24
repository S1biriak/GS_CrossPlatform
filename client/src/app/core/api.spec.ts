import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { API_URL, Api, params } from './api';
describe('API requests', () => {
  let api: Api, requests: HttpTestingController;
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: API_URL, useValue: '/api' },
      ],
    });
    api = TestBed.inject(Api);
    requests = TestBed.inject(HttpTestingController);
  });
  afterEach(() => requests.verify());
  it('combines list filters and omits empty query parameters', () => {
    api
      .wishes({ gameId: 'g1', participantId: 'p1', search: 'книга & чай', sort: '-estimatedPrice' })
      .subscribe();
    const req = requests.expectOne((r) => r.url === '/api/wishes');
    expect(req.request.params.get('search')).toBe('книга & чай');
    expect(req.request.params.get('sort')).toBe('-estimatedPrice');
    expect(req.request.params.get('gameId')).toBe('g1');
    req.flush([]);
    expect(params({ search: '', status: null, sort: 'title' }).keys()).toEqual(['sort']);
  });
  it('sends only the rename DTO when updating a participant', () => {
    api.updateParticipant('p1', 'Анна').subscribe();
    const req = requests.expectOne('/api/participants/p1');
    expect(req.request.method).toBe('PUT');
    expect(req.request.body).toEqual({ displayName: 'Анна' });
    req.flush({});
  });
  it('keeps game version and literal date in PUT', () => {
    const body = {
      title: 'Игра',
      description: null,
      budget: 2500.5,
      exchangeDate: '2027-01-01',
      version: 7,
    };
    api.updateGame('g1', body).subscribe();
    const req = requests.expectOne('/api/games/g1');
    expect(req.request.body).toEqual(body);
    req.flush({});
  });
  it('preserves null price in a wish DTO', () => {
    api
      .createWish({
        participantId: 'p1',
        title: 'Книга',
        description: null,
        link: null,
        estimatedPrice: null,
      })
      .subscribe();
    const req = requests.expectOne('/api/wishes');
    expect(req.request.body.estimatedPrice).toBeNull();
    req.flush({});
  });
});
