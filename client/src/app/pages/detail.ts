import { Component, computed, DestroyRef, inject, signal } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import {
  catchError,
  combineLatest,
  forkJoin,
  map,
  Observable,
  of,
  startWith,
  Subject,
  switchMap,
} from 'rxjs';
import { MatDialog } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';
import { Api } from '../core/api';
import { Entity, Game, Participant, ReadinessReport, Row, Wish } from '../core/models';
import { Session } from '../core/session';
import { errorMessage, safeLink } from '../core/validation';
import { UI, confirm, toast } from '../shared/ui';
import { EditorDialog, RecordForm } from '../shared/record-form';
import { WishCards } from '../shared/wish-cards';

interface Detail {
  record: Row;
  game: Game;
  participants: Participant[];
  wishes: Wish[];
  readiness: ReadinessReport | null;
}
@Component({
  imports: [...UI, WishCards],
  template: `<a class="back-link" [routerLink]="['/', kind()]">← К списку</a>
    <app-state [loading]="loading()" [error]="error()" [retry]="reload" />
    @if (data(); as d) {
      @if (!loading() && !error()) {
        <section class="page-heading">
          <div>
            <span class="eyebrow">{{
              kind() === 'games'
                ? 'ПОДРОБНОСТИ ИГРЫ'
                : kind() === 'participants'
                  ? 'КАРТОЧКА УЧАСТНИКА'
                  : 'КАРТОЧКА ПОЖЕЛАНИЯ'
            }}</span>
            <h1>{{ title() }}</h1>
            @if (kind() !== 'games') {
              <p>
                <a [routerLink]="['/games', d.game.id]">{{ d.game.title }} ↗</a>
              </p>
            }
          </div>
          <app-status [status]="d.game.status" />
        </section>
        <div class="detail-layout">
          <section class="detail-main surface">
            @if (kind() === 'games' || kind() === 'wishes') {
              <p class="description">{{ $any(d.record).description || 'Описание не добавлено' }}</p>
            }
            <dl class="detail-facts">
              <div>
                <dt>Бюджет подарка</dt>
                <dd>{{ d.game.budget | money }}</dd>
              </div>
              <div>
                <dt>Дата обмена</dt>
                <dd>{{ d.game.exchangeDate | calendar }}</dd>
              </div>
              @if (d.readiness; as r) {
                <div>
                  <dt>Участников</dt>
                  <dd>{{ r.participantCount }}</dd>
                </div>
                <div>
                  <dt>С пожеланиями</dt>
                  <dd>{{ r.participantsWithWishes }}</dd>
                </div>
              }
              @if (kind() === 'wishes') {
                <div>
                  <dt>Примерная цена</dt>
                  <dd>{{ $any(d.record).estimatedPrice | money }}</dd>
                </div>
                <div>
                  <dt>Для участника</dt>
                  <dd>
                    <a [routerLink]="['/participants', d.participants[0].id]"
                      >{{ d.participants[0].displayName }} ↗</a
                    >
                  </dd>
                </div>
              }
            </dl>
            @if (kind() === 'wishes' && wishLink(); as url) {
              <a mat-stroked-button [href]="url" target="_blank" rel="noopener noreferrer"
                >Открыть ссылку на подарок ↗</a
              >
            }
            @if (d.game.status !== 'Registration') {
              <p class="notice">
                Жеребьёвка уже проведена. Игра, участники и пожелания доступны только для чтения.
              </p>
            }
            @if (canEdit()) {
              <div class="form-actions">
                @if (kind() === 'games') {
                  <a mat-stroked-button [routerLink]="['/games', d.game.id, 'edit']"
                    >Редактировать игру</a
                  >
                } @else {
                  <button mat-stroked-button (click)="edit()">Редактировать</button>
                }
                <button mat-button class="danger-text" [disabled]="busy()" (click)="remove()">
                  Удалить
                </button>
              </div>
            }
          </section>
          <aside class="detail-aside surface">
            <span class="eyebrow">СЛЕДУЮЩИЙ ШАГ</span>
            @if (isParticipant()) {
              <h2>Кому готовить сюрприз?</h2>
              <p>
                {{
                  d.game.status === 'Registration'
                    ? 'Имя вашего получателя откроется после жеребьёвки.'
                    : 'Узнайте, кому вы дарите подарок, и посмотрите его пожелания.'
                }}
              </p>
              <a mat-flat-button [routerLink]="['/games', d.game.id, 'recipient']"
                >Мой получатель ↗</a
              >
            } @else {
              <h2>Создаём праздник вместе</h2>
              <p>Персональный получатель появится, если ваш аккаунт участвует в этой игре.</p>
            }
            <a mat-button routerLink="/reports" [queryParams]="{ gameId: d.game.id }"
              >Отчёты по игре ↗</a
            >
            @if (session.isAdmin() && kind() === 'games') {
              @if (d.game.status === 'Registration') {
                <div class="aside-action">
                  <p>Для жеребьёвки нужно не менее трёх участников.</p>
                  <button
                    mat-flat-button
                    [disabled]="busy() || !d.readiness?.canDraw"
                    (click)="transition('draw')"
                  >
                    {{ busy() ? 'Выполняем…' : 'Провести жеребьёвку' }}
                  </button>
                </div>
              }
              @if (d.game.status === 'Drawn') {
                <div class="aside-action">
                  <button mat-flat-button [disabled]="busy()" (click)="transition('complete')">
                    Завершить игру
                  </button>
                </div>
              }
            }
          </aside>
        </div>
        @if (kind() === 'games') {
          <section class="related-section">
            <div class="section-heading">
              <div>
                <span class="eyebrow">ЛЮДИ, КОТОРЫЕ РЯДОМ</span>
                <h2>{{ session.isAdmin() ? 'Участники игры' : 'Доступные участники' }}</h2>
              </div>
              @if (canEdit()) {
                <button mat-stroked-button (click)="create('participants')">
                  + Добавить участника
                </button>
              }
            </div>
            @if (!session.isAdmin()) {
              <p class="muted">Здесь показаны только доступные вам записи.</p>
            }
            <div class="cards compact-cards">
              @for (p of d.participants; track p.id) {
                <article class="participant-card">
                  <span class="avatar" aria-hidden="true">{{ p.displayName.slice(0, 1) }}</span>
                  <div>
                    <h3>
                      <a [routerLink]="['/participants', p.id]">{{ p.displayName }}</a>
                    </h3>
                    <span class="muted">{{
                      p.userAccountId === session.account()?.id ? 'Это вы' : 'Участник игры'
                    }}</span>
                  </div>
                  <a
                    mat-button
                    [routerLink]="['/participants', p.id]"
                    [attr.aria-label]="'Открыть участника ' + p.displayName"
                    >↗</a
                  >
                </article>
              }
            </div>
            @if (!d.participants.length) {
              <p class="notice">Доступных участников пока нет.</p>
            }
          </section>
        }
        @if (kind() !== 'wishes') {
          <section class="related-section">
            <div class="section-heading">
              <div>
                <span class="eyebrow">ПОДСКАЗКИ ДЛЯ САНТЫ</span>
                <h2>
                  {{ kind() === 'participants' ? 'Пожелания участника' : 'Доступные пожелания' }}
                </h2>
              </div>
              @if (canEdit()) {
                <button mat-stroked-button (click)="create('wishes')">+ Добавить пожелание</button>
              }
            </div>
            <app-wish-cards [wishes]="d.wishes" />
          </section>
        }
      }
    }`,
})
export class DetailPage {
  private readonly api = inject(Api);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly dialog = inject(MatDialog);
  private readonly snack = inject(MatSnackBar);
  private readonly destroy = inject(DestroyRef);
  private readonly refresh = new Subject<void>();
  readonly session = inject(Session);
  readonly kind = signal<Entity>('games');
  readonly loading = signal(true);
  readonly error = signal('');
  readonly busy = signal(false);
  readonly data = signal<Detail | null>(null);
  readonly title = computed(() => {
    const row = this.data()?.record;
    return row && ('title' in row ? row.title : 'displayName' in row ? row.displayName : row.login);
  });
  readonly canEdit = computed(
    () => this.session.isAdmin() && this.data()?.game.status === 'Registration',
  );
  readonly isParticipant = computed(() =>
    this.data()?.participants.some((p) => p.userAccountId === this.session.account()?.id),
  );
  readonly wishLink = computed(() =>
    this.kind() === 'wishes' ? safeLink((this.data()?.record as Wish)?.link) : null,
  );
  constructor() {
    combineLatest([this.route.data, this.route.paramMap, this.refresh.pipe(startWith(undefined))])
      .pipe(
        switchMap(([info, params]) => {
          this.kind.set(info['kind']);
          this.loading.set(true);
          this.error.set('');
          this.data.set(null);
          return this.load(this.kind(), params.get('id')!).pipe(
            catchError((e) => {
              this.error.set(errorMessage(e));
              return of(null);
            }),
          );
        }),
        takeUntilDestroyed(),
      )
      .subscribe((data) => {
        this.data.set(data);
        this.loading.set(false);
      });
  }
  readonly reload = () => this.refresh.next();
  private load(kind: Entity, id: string): Observable<Detail> {
    if (kind === 'games')
      return forkJoin({
        record: this.api.game(id),
        participants: this.api.participants({ gameId: id }),
        wishes: this.api.wishes({ gameId: id }),
        readiness: this.api.readiness(id),
      }).pipe(map((d) => ({ ...d, game: d.record })));
    if (kind === 'participants')
      return this.api
        .participant(id)
        .pipe(
          switchMap((p) =>
            forkJoin({
              game: this.api.game(p.gameId),
              wishes: this.api.wishes({ participantId: p.id }),
            }).pipe(map((d) => ({ ...d, record: p, participants: [p], readiness: null }))),
          ),
        );
    return this.api
      .wish(id)
      .pipe(
        switchMap((w) =>
          this.api
            .participant(w.participantId)
            .pipe(
              switchMap((p) =>
                this.api
                  .game(p.gameId)
                  .pipe(
                    map((game) => ({
                      record: w,
                      game,
                      participants: [p],
                      wishes: [w],
                      readiness: null,
                    })),
                  ),
              ),
            ),
        ),
      );
  }
  edit() {
    this.openEditor(this.kind(), this.data()!.record.id);
  }
  create(kind: Entity) {
    this.openEditor(kind);
  }
  private openEditor(kind: Entity, id?: string) {
    this.dialog
      .open(EditorDialog, {
        data: {
          kind,
          id,
          gameId: this.data()!.game.id,
          participantId: this.kind() === 'participants' ? this.data()!.record.id : '',
        },
        width: '600px',
        maxWidth: 'calc(100vw - 24px)',
      })
      .afterClosed()
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe((saved) => {
        if (saved) this.reload();
      });
  }
  transition(action: 'draw' | 'complete') {
    if (this.busy()) return;
    confirm(this.dialog, {
      title: action === 'draw' ? 'Провести жеребьёвку?' : 'Завершить игру?',
      message:
        action === 'draw'
          ? 'Сервер назначит каждому участнику получателя. После этого изменить игру, участников и пожелания будет нельзя.'
          : 'Игра перейдёт в статус «Завершена». Вернуть её к предыдущему статусу нельзя.',
      action: action === 'draw' ? 'Провести жеребьёвку' : 'Завершить',
    })
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe((ok) => {
        if (!ok || this.busy()) return;
        this.busy.set(true);
        (action === 'draw'
          ? this.api.draw(this.data()!.game.id)
          : this.api.complete(this.data()!.game.id)
        )
          .pipe(takeUntilDestroyed(this.destroy))
          .subscribe({
            next: () => {
              this.busy.set(false);
              toast(this.snack, action === 'draw' ? 'Жеребьёвка проведена' : 'Игра завершена');
              this.reload();
            },
            error: (e) => {
              this.busy.set(false);
              toast(this.snack, errorMessage(e));
            },
          });
      });
  }
  remove() {
    if (this.busy()) return;
    confirm(this.dialog, {
      title: `Удалить «${this.title()}»?`,
      message:
        this.kind() === 'games'
          ? 'Игра, все её участники и пожелания будут удалены без возможности восстановления.'
          : this.kind() === 'participants'
            ? 'Участник и его пожелания будут удалены без возможности восстановления.'
            : 'Пожелание будет удалено без возможности восстановления.',
      action: 'Удалить',
      danger: true,
    })
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe((ok) => {
        if (!ok || this.busy()) return;
        this.busy.set(true);
        const id = this.data()!.record.id;
        (this.kind() === 'games'
          ? this.api.deleteGame(id)
          : this.kind() === 'participants'
            ? this.api.deleteParticipant(id)
            : this.api.deleteWish(id)
        )
          .pipe(takeUntilDestroyed(this.destroy))
          .subscribe({
            next: () => {
              this.busy.set(false);
              toast(this.snack, 'Запись удалена');
              void this.router.navigate(['/', this.kind()]);
            },
            error: (e) => {
              this.busy.set(false);
              toast(this.snack, errorMessage(e));
            },
          });
      });
  }
}
@Component({
  imports: [...UI, RecordForm],
  template: `<a class="back-link" routerLink="/games">← К играм</a>
    <section class="page-heading">
      <div>
        <span class="eyebrow">ОРГАНИЗАТОРУ</span>
        <h1>{{ id() ? 'Редактирование игры' : 'Начнём новую историю' }}</h1>
        <p>Задайте бюджет и дату, а затем пригласите участников.</p>
      </div>
    </section>
    <section class="surface editor-page">
      @for (recordId of [id()]; track recordId) {
        <app-record-form
          kind="games"
          [id]="recordId"
          (saved)="saved($event)"
          (cancelled)="cancel()"
        />
      }
    </section>`,
})
export class GameFormPage {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  readonly id = toSignal(this.route.paramMap.pipe(map((p) => p.get('id') || '')), {
    initialValue: '',
  });
  saved(row: Row) {
    void this.router.navigate(['/games', row.id]);
  }
  cancel() {
    void this.router.navigate(this.id() ? ['/games', this.id()] : ['/games']);
  }
}
