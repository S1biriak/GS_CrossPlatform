import { Component, inject, signal } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { catchError, combineLatest, forkJoin, map, of, startWith, Subject, switchMap } from 'rxjs';
import { Api } from '../core/api';
import { BudgetReport, GameReport, ReadinessReport } from '../core/models';
import { errorMessage } from '../core/validation';
import { UI } from '../shared/ui';
@Component({
  imports: UI,
  template: `<section class="page-heading">
      <div>
        <span class="eyebrow">ПРАЗДНИК В ЦИФРАХ</span>
        <h1>Отчёты<span class="heading-dot">.</span></h1>
        <p>Готовность участников и ориентиры для подарков.</p>
      </div>
      <button mat-stroked-button (click)="reload()" [disabled]="loading()">Обновить</button>
    </section>
    <app-state
      [loading]="loading()"
      [error]="error()"
      [empty]="!reports().length"
      [retry]="reload"
      message="Отчёты появятся, когда вам будут доступны игры."
    />
    @if (!loading() && !error() && reports().length) {
      <section class="surface">
        <div class="section-heading">
          <h2>Обзор игр</h2>
          <span class="muted">Данные сервера</span>
        </div>
        <div class="table-scroll">
          <table class="report-table">
            <thead>
              <tr>
                <th>Игра</th>
                <th>Статус</th>
                <th>Бюджет</th>
                <th>Обмен</th>
                <th>Участников</th>
                <th>Пожеланий</th>
                <th>С пожеланиями</th>
              </tr>
            </thead>
            <tbody>
              @for (game of reports(); track game.id) {
                <tr>
                  <td>
                    <button class="text-button" (click)="select(game.id)">{{ game.title }}</button>
                  </td>
                  <td><app-status [status]="game.status" /></td>
                  <td>{{ game.budget | money }}</td>
                  <td>{{ game.exchangeDate | calendar }}</td>
                  <td>{{ game.participantCount }}</td>
                  <td>{{ game.wishCount }}</td>
                  <td>{{ game.participantsWithWishes }}</td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      </section>
      <section class="related-section">
        <div class="section-heading">
          <h2>Подробный отчёт</h2>
          <mat-form-field appearance="outline"
            ><mat-label>Игра для отчёта</mat-label
            ><mat-select [value]="selected()" (selectionChange)="select($event.value)"
              ><mat-option value="">Выберите игру</mat-option>
              @for (game of reports(); track game.id) {
                <mat-option [value]="game.id">{{ game.title }}</mat-option>
              }
            </mat-select></mat-form-field
          >
        </div>
        @if (!selected()) {
          <p class="notice">
            Выберите игру, чтобы увидеть готовность к жеребьёвке и бюджетный отчёт.
          </p>
        }
        @if (readiness(); as r) {
          <div class="report-grid">
            <section class="surface">
              <span class="eyebrow">ГОТОВНОСТЬ К ЖЕРЕБЬЁВКЕ</span>
              <h3>
                {{ r.canDraw ? 'Можно проводить жеребьёвку' : 'Жеребьёвка сейчас недоступна' }}
              </h3>
              <dl class="report-facts">
                <div>
                  <dt>Всего участников</dt>
                  <dd>{{ r.participantCount }}</dd>
                </div>
                <div>
                  <dt>С пожеланиями</dt>
                  <dd>{{ r.participantsWithWishes }}</dd>
                </div>
                <div>
                  <dt>Без пожеланий</dt>
                  <dd>{{ r.participantsWithoutWishes }}</dd>
                </div>
              </dl>
              <p class="muted">
                Нужно минимум 3 участника и статус «Набор участников». Пожелания необязательны.
              </p>
              @if (r.namesWithoutWishes !== null) {
                <h4>Кто ещё не добавил пожелания</h4>
                @if (r.namesWithoutWishes.length) {
                  <ul class="names-list">
                    @for (name of r.namesWithoutWishes; track $index) {
                      <li>{{ name }}</li>
                    }
                  </ul>
                } @else {
                  <p class="muted">У всех участников есть пожелания.</p>
                }
              }
            </section>
            @if (budget(); as b) {
              <section class="surface">
                <span class="eyebrow">БЮДЖЕТ ПОДАРКОВ</span>
                <h3>{{ b.budget | money }} <small>на подарок</small></h3>
                <dl class="report-facts">
                  <div>
                    <dt>Пожеланий с ценой</dt>
                    <dd>{{ b.knownPriceCount }}</dd>
                  </div>
                  <div>
                    <dt>Без указанной цены</dt>
                    <dd>{{ b.unknownPriceCount }}</dd>
                  </div>
                  <div>
                    <dt>Минимальная цена</dt>
                    <dd>{{ b.minimum | money }}</dd>
                  </div>
                  <div>
                    <dt>Максимальная цена</dt>
                    <dd>{{ b.maximum | money }}</dd>
                  </div>
                  <div>
                    <dt>Средняя цена</dt>
                    <dd>{{ b.average | money }}</dd>
                  </div>
                  <div>
                    <dt>Выше бюджета</dt>
                    <dd>{{ b.overBudgetCount }}</dd>
                  </div>
                </dl>
              </section>
            }
          </div>
          <a class="back-link" [routerLink]="['/games', r.gameId]">Открыть игру ↗</a>
        }
      </section>
    }`,
})
export class ReportsPage {
  private readonly api = inject(Api);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly refresh = new Subject<void>();
  readonly loading = signal(true);
  readonly error = signal('');
  readonly reports = signal<GameReport[]>([]);
  readonly selected = signal('');
  readonly readiness = signal<ReadinessReport | null>(null);
  readonly budget = signal<BudgetReport | null>(null);
  constructor() {
    combineLatest([this.route.queryParamMap, this.refresh.pipe(startWith(undefined))])
      .pipe(
        switchMap(([params]) => {
          const id = params.get('gameId') || '';
          this.selected.set(id);
          this.loading.set(true);
          this.error.set('');
          this.readiness.set(null);
          this.budget.set(null);
          return this.api.reports().pipe(
            switchMap((reports) =>
              id
                ? forkJoin({ readiness: this.api.readiness(id), budget: this.api.budget(id) }).pipe(
                    map((details) => ({ reports, ...details })),
                  )
                : of({ reports, readiness: null, budget: null }),
            ),
            catchError((e) => {
              this.error.set(errorMessage(e));
              return of({ reports: [] as GameReport[], readiness: null, budget: null });
            }),
          );
        }),
        takeUntilDestroyed(),
      )
      .subscribe((data) => {
        this.reports.set(data.reports);
        this.readiness.set(data.readiness);
        this.budget.set(data.budget);
        this.loading.set(false);
      });
  }
  readonly reload = () => this.refresh.next();
  select(id: string) {
    void this.router.navigate([], { relativeTo: this.route, queryParams: { gameId: id || null } });
  }
}
