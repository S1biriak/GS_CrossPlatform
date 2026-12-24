import { inject, Injectable, InjectionToken } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import {
  Account,
  BudgetReport,
  Game,
  GameReport,
  GameRequest,
  Participant,
  ParticipantRequest,
  ReadinessReport,
  Recipient,
  Wish,
  WishRequest,
} from './models';

export const API_URL = new InjectionToken<string>('API_URL');
export interface RuntimeConfig {
  apiUrl: string;
}
export function normalizeApiUrl(value: string): string {
  const url = new URL(value, window.location.origin);
  if (
    !['http:', 'https:'].includes(url.protocol) ||
    url.username ||
    url.password ||
    url.search ||
    url.hash
  )
    throw new Error('Некорректный адрес API');
  if (window.location.protocol === 'https:' && url.protocol !== 'https:')
    throw new Error('Для HTTPS-сайта нужен HTTPS API');
  return url.href.replace(/\/+$/, '');
}
export function params(values: Record<string, string | undefined | null>): HttpParams {
  let result = new HttpParams();
  for (const [key, value] of Object.entries(values)) if (value) result = result.set(key, value);
  return result;
}
@Injectable({ providedIn: 'root' })
export class Api {
  private readonly http = inject(HttpClient);
  readonly base = inject(API_URL);
  accounts(search = '') {
    return this.http.get<Account[]>(`${this.base}/accounts`, { params: params({ search }) });
  }
  createAccount(body: { login: string; password: string }) {
    return this.http.post<Account>(`${this.base}/accounts`, body);
  }
  games(query: Record<string, string> = {}) {
    return this.http.get<Game[]>(`${this.base}/games`, { params: params(query) });
  }
  game(id: string) {
    return this.http.get<Game>(`${this.base}/games/${encodeURIComponent(id)}`);
  }
  createGame(body: GameRequest) {
    return this.http.post<Game>(`${this.base}/games`, body);
  }
  updateGame(id: string, body: GameRequest) {
    return this.http.put<Game>(`${this.base}/games/${encodeURIComponent(id)}`, body);
  }
  deleteGame(id: string) {
    return this.http.delete<void>(`${this.base}/games/${encodeURIComponent(id)}`);
  }
  draw(id: string) {
    return this.http.post<Game>(`${this.base}/games/${encodeURIComponent(id)}/draw`, {});
  }
  complete(id: string) {
    return this.http.post<Game>(`${this.base}/games/${encodeURIComponent(id)}/complete`, {});
  }
  participants(query: Record<string, string> = {}) {
    return this.http.get<Participant[]>(`${this.base}/participants`, { params: params(query) });
  }
  participant(id: string) {
    return this.http.get<Participant>(`${this.base}/participants/${encodeURIComponent(id)}`);
  }
  createParticipant(body: ParticipantRequest) {
    return this.http.post<Participant>(`${this.base}/participants`, body);
  }
  updateParticipant(id: string, displayName: string) {
    return this.http.put<Participant>(`${this.base}/participants/${encodeURIComponent(id)}`, {
      displayName,
    });
  }
  deleteParticipant(id: string) {
    return this.http.delete<void>(`${this.base}/participants/${encodeURIComponent(id)}`);
  }
  wishes(query: Record<string, string> = {}) {
    return this.http.get<Wish[]>(`${this.base}/wishes`, { params: params(query) });
  }
  wish(id: string) {
    return this.http.get<Wish>(`${this.base}/wishes/${encodeURIComponent(id)}`);
  }
  createWish(body: WishRequest) {
    return this.http.post<Wish>(`${this.base}/wishes`, body);
  }
  updateWish(id: string, body: WishRequest) {
    return this.http.put<Wish>(`${this.base}/wishes/${encodeURIComponent(id)}`, body);
  }
  deleteWish(id: string) {
    return this.http.delete<void>(`${this.base}/wishes/${encodeURIComponent(id)}`);
  }
  recipient(id: string) {
    return this.http.get<Recipient>(`${this.base}/me/games/${encodeURIComponent(id)}/recipient`);
  }
  reports() {
    return this.http.get<GameReport[]>(`${this.base}/reports/games`);
  }
  readiness(id: string) {
    return this.http.get<ReadinessReport>(
      `${this.base}/reports/games/${encodeURIComponent(id)}/readiness`,
    );
  }
  budget(id: string) {
    return this.http.get<BudgetReport>(
      `${this.base}/reports/games/${encodeURIComponent(id)}/budget`,
    );
  }
}
