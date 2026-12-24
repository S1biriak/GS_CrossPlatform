import { Component, inject, signal } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { catchError, combineLatest, forkJoin, map, of, startWith, Subject, switchMap } from 'rxjs';
import { Api } from '../core/api';
import { Game, Recipient } from '../core/models';
import { Session } from '../core/session';
import { errorMessage } from '../core/validation';
import { UI } from '../shared/ui';
import { WishCards } from '../shared/wish-cards';
@Component({
  imports: [...UI, WishCards],
  template: `<a class="back-link" [routerLink]="['/games', game()?.id || id]">← К игре</a>
    <section class="page-heading">
      <div>
        <span class="eyebrow">ЭТО ВАШ МАЛЕНЬКИЙ СЕКРЕТ</span>
        <h1>Мой получатель<span class="heading-dot">.</span></h1>
        <p>{{ game()?.title }}</p>
      </div>
    </section>
    <app-state [loading]="loading()" [error]="error()" [retry]="reload" />
    @if (!loading() && !error()) {
      @if (message()) {
        <div class="surface state">
          <span class="state-symbol" aria-hidden="true">✧</span>
          <h2>{{ message() }}</h2>
          <p>Организатор управляет составом игры и проводит жеребьёвку.</p>
        </div>
      }
      @if (recipient(); as r) {
        <section class="recipient-reveal">
          <span class="eyebrow">ВЫ ГОТОВИТЕ ПОДАРОК ДЛЯ</span>
          <h2>{{ r.recipient.displayName }}</h2>
          <p>Пусть ваш сюрприз станет доброй частью праздника.</p>
          <dl class="card-facts">
            <div>
              <dt>Бюджет подарка</dt>
              <dd>{{ r.budget | money }}</dd>
            </div>
            <div>
              <dt>Дата обмена</dt>
              <dd>{{ r.exchangeDate | calendar }}</dd>
            </div>
          </dl>
        </section>
        <section class="related-section">
          <div class="section-heading">
            <h2>О чём мечтает {{ r.recipient.displayName }}</h2>
            <a mat-button [routerLink]="['/participants', r.recipient.id]">Карточка участника ↗</a>
          </div>
          <app-wish-cards [wishes]="r.wishes" />
        </section>
      }
    }`,
})
export class RecipientPage {
  private readonly api = inject(Api);
  private readonly route = inject(ActivatedRoute);
  private readonly session = inject(Session);
  private readonly refresh = new Subject<void>();
  readonly loading = signal(true);
  readonly error = signal('');
  readonly message = signal('');
  readonly game = signal<Game | null>(null);
  readonly recipient = signal<Recipient | null>(null);
  id = '';
  constructor() {
    combineLatest([this.route.paramMap, this.refresh.pipe(startWith(undefined))])
      .pipe(
        switchMap(([params]) => {
          this.id = params.get('id')!;
          this.loading.set(true);
          this.error.set('');
          this.message.set('');
          this.recipient.set(null);
          return forkJoin({
            game: this.api.game(this.id),
            participants: this.api.participants({ gameId: this.id }),
          }).pipe(
            switchMap(({ game, participants }) => {
              this.game.set(game);
              if (!participants.some((p) => p.userAccountId === this.session.account()?.id)) {
                this.message.set('Ваш аккаунт не участвует в этой игре');
                return of(null);
              }
              if (game.status === 'Registration') {
                this.message.set('Ждём жеребьёвку');
                return of(null);
              }
              return this.api.recipient(this.id);
            }),
            catchError((e) => {
              this.error.set(errorMessage(e));
              return of(null);
            }),
          );
        }),
        takeUntilDestroyed(),
      )
      .subscribe((recipient) => {
        this.recipient.set(recipient);
        this.loading.set(false);
      });
  }
  readonly reload = () => this.refresh.next();
}
