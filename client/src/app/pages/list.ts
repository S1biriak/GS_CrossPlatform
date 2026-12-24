import { Component, computed, DestroyRef, inject, signal } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  catchError,
  combineLatest,
  debounceTime,
  distinctUntilChanged,
  forkJoin,
  Observable,
  of,
  startWith,
  Subject,
  switchMap,
} from 'rxjs';
import { MatDialog } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';
import { Sort } from '@angular/material/sort';
import { Api } from '../core/api';
import {
  Entity,
  ENTITY_LABELS,
  Game,
  Participant,
  Row,
  Wish,
  Account,
  STATUS_LABELS,
} from '../core/models';
import { Session } from '../core/session';
import { errorMessage, safeLink } from '../core/validation';
import { UI, confirm, toast } from '../shared/ui';
import { CREATE_LABELS, EditorDialog } from '../shared/record-form';

const SORTS: Record<Entity, string[]> = {
  games: ['title', '-title', 'budget', '-budget', 'exchangeDate', '-exchangeDate'],
  participants: ['displayName', '-displayName'],
  wishes: ['title', '-title', 'estimatedPrice', '-estimatedPrice'],
  accounts: [],
};
interface Column {
  key: string;
  label: string;
  sort?: boolean;
}
const COLUMNS: Record<Entity, Column[]> = {
  games: [
    { key: 'title', label: 'Игра', sort: true },
    { key: 'budget', label: 'Бюджет', sort: true },
    { key: 'exchangeDate', label: 'Дата обмена', sort: true },
    { key: 'status', label: 'Статус' },
  ],
  participants: [
    { key: 'displayName', label: 'Участник', sort: true },
    { key: 'game', label: 'Игра' },
  ],
  wishes: [
    { key: 'title', label: 'Пожелание', sort: true },
    { key: 'participant', label: 'Участник' },
    { key: 'estimatedPrice', label: 'Цена', sort: true },
    { key: 'link', label: 'Ссылка' },
  ],
  accounts: [
    { key: 'login', label: 'Логин' },
    { key: 'role', label: 'Роль' },
  ],
};
@Component({
  imports: [...UI, ReactiveFormsModule],
  template: ` <section class="page-heading">
      <div>
        <span class="eyebrow">{{
          kind() === 'games' ? 'ВРЕМЯ ДАРИТЬ РАДОСТЬ' : 'ВСЁ ДЛЯ ВАШЕГО ОБМЕНА'
        }}</span>
        <h1>{{ labels[kind()] }}<span class="heading-dot">.</span></h1>
        <p>{{ subtitle() }}</p>
      </div>
      @if (session.isAdmin()) {
        @if (kind() === 'games') {
          <a mat-flat-button routerLink="/games/new">+ {{ createLabels[kind()] }}</a>
        } @else {
          <button mat-flat-button (click)="edit()" [disabled]="loading() || !!error()">
            + {{ createLabels[kind()] }}
          </button>
        }
      }
    </section>
    @if (kind() === 'games') {
      <div class="season-note">
        <span class="small-gift" aria-hidden="true">✧</span>
        <div>
          <strong>У каждого подарка есть своя история</strong>
          <p>Начните новую игру или загляните в ту, где вас уже ждут.</p>
        </div>
        <span class="season-number" aria-hidden="true">01 — 03</span>
      </div>
    }
    <section class="list-panel">
      <div class="filters">
        <mat-form-field appearance="outline" class="search-field"
          ><mat-label>Поиск</mat-label
          ><input
            matInput
            [formControl]="search"
            [placeholder]="
              kind() === 'accounts'
                ? 'По логину'
                : kind() === 'participants'
                  ? 'По имени'
                  : 'По названию и описанию'
            "
        /></mat-form-field>
        @if (kind() === 'games') {
          <mat-form-field appearance="outline"
            ><mat-label>Статус</mat-label
            ><mat-select
              [value]="query()['status'] || ''"
              (selectionChange)="patch({ status: $event.value || null })"
              ><mat-option value="">Все статусы</mat-option>
              @for (status of statuses; track status) {
                <mat-option [value]="status">{{ statusLabels[status] }}</mat-option>
              }
            </mat-select></mat-form-field
          >
        }
        @if (kind() === 'participants' || kind() === 'wishes') {
          <mat-form-field appearance="outline"
            ><mat-label>Игра</mat-label
            ><mat-select
              [value]="query()['gameId'] || ''"
              (selectionChange)="patch({ gameId: $event.value || null, participantId: null })"
              ><mat-option value="">Все игры</mat-option>
              @for (game of games(); track game.id) {
                <mat-option [value]="game.id">{{ game.title }}</mat-option>
              }
            </mat-select></mat-form-field
          >
        }
        @if (kind() === 'wishes') {
          <mat-form-field appearance="outline"
            ><mat-label>Участник</mat-label
            ><mat-select
              [value]="query()['participantId'] || ''"
              (selectionChange)="patch({ participantId: $event.value || null })"
              ><mat-option value="">Все доступные</mat-option>
              @for (p of filterParticipants(); track p.id) {
                <mat-option [value]="p.id">{{ p.displayName }}</mat-option>
              }
            </mat-select></mat-form-field
          >
        }
        <button mat-button (click)="reset()" [disabled]="!filtered()">Сбросить фильтры</button>
      </div>
      <div class="list-toolbar">
        <span class="muted" aria-live="polite">{{
          loading() ? 'Загрузка…' : 'Записей: ' + rows().length
        }}</span>
        <div class="list-display-controls">
          @if (kind() !== 'accounts') {
            <mat-form-field appearance="outline" class="sort-field"
              ><mat-label>Сортировка</mat-label
              ><mat-select [value]="sort()" (selectionChange)="patch({ sort: $event.value })">
                @for (option of sortOptions(); track option.value) {
                  <mat-option [value]="option.value">{{ option.label }}</mat-option>
                }
              </mat-select></mat-form-field
            >
            <mat-button-toggle-group
              aria-label="Вид списка"
              [value]="view()"
              (change)="patch({ view: $event.value })"
              ><mat-button-toggle value="cards" aria-label="Карточки"
                >▦ <span class="view-label">Карточки</span></mat-button-toggle
              ><mat-button-toggle value="table" aria-label="Таблица"
                >☷ <span class="view-label">Таблица</span></mat-button-toggle
              ></mat-button-toggle-group
            >
          }
        </div>
      </div>
      <app-state
        [loading]="loading()"
        [error]="error()"
        [empty]="rows().length === 0"
        [filtered]="filtered()"
        [retry]="reload"
        [message]="emptyMessage()"
      />
      @if (!loading() && !error() && rows().length) {
        @if (view() === 'table' || kind() === 'accounts') {
          <div class="table-scroll">
            <table
              mat-table
              [dataSource]="rows()"
              matSort
              [matSortActive]="sortKey()"
              [matSortDirection]="sort().startsWith('-') ? 'desc' : 'asc'"
              [matSortDisableClear]="true"
              (matSortChange)="sortTable($event)"
            >
              @for (column of columns(); track column.key) {
                <ng-container [matColumnDef]="column.key"
                  ><th
                    mat-header-cell
                    *matHeaderCellDef
                    [mat-sort-header]="column.key"
                    [disabled]="!column.sort"
                  >
                    {{ column.label }}
                  </th>
                  <td mat-cell *matCellDef="let row">
                    @if (column.key === 'title' || column.key === 'displayName') {
                      <a class="record-title" [routerLink]="detailLink(row)">{{ title(row) }}</a>
                      @if ($any(row).description) {
                        <span class="cell-description">{{ $any(row).description }}</span>
                      }
                    } @else if (column.key === 'status') {
                      <app-status [status]="$any(row).status" />
                    } @else if (column.key === 'budget') {
                      {{ $any(row).budget | money }}
                    } @else if (column.key === 'estimatedPrice') {
                      {{ $any(row).estimatedPrice | money }}
                    } @else if (column.key === 'exchangeDate') {
                      {{ $any(row).exchangeDate | calendar }}
                    } @else if (column.key === 'link') {
                      @if (link(row); as url) {
                        <a
                          class="external-link"
                          [href]="url"
                          target="_blank"
                          rel="noopener noreferrer"
                          >Открыть ↗</a
                        >
                      } @else {
                        —
                      }
                    } @else {
                      {{ cell(row, column.key) }}
                    }
                  </td></ng-container
                >
              }
              <ng-container matColumnDef="actions"
                ><th mat-header-cell *matHeaderCellDef>Действия</th>
                <td mat-cell *matCellDef="let row">
                  <div class="row-actions">
                    @if (kind() !== 'accounts') {
                      <a
                        mat-button
                        [routerLink]="detailLink(row)"
                        [attr.aria-label]="'Открыть ' + title(row)"
                        >Открыть ↗</a
                      >
                    }
                    @if (canEdit(row)) {
                      <button mat-button (click)="edit(row)" [disabled]="mutating()">
                        Изменить</button
                      ><button
                        mat-button
                        class="danger-text"
                        (click)="remove(row)"
                        [disabled]="mutating()"
                      >
                        Удалить
                      </button>
                    }
                  </div>
                </td></ng-container
              >
              <tr mat-header-row *matHeaderRowDef="displayedColumns()"></tr>
              <tr mat-row *matRowDef="let row; columns: displayedColumns()"></tr>
            </table>
          </div>
        } @else {
          <div class="cards">
            @for (row of rows(); track row.id; let i = $index) {
              <article class="record-card">
                <div class="card-top">
                  <span class="card-index">{{ (i + 1).toString().padStart(2, '0') }}</span>
                  @if (kind() === 'games') {
                    <app-status [status]="$any(row).status" />
                  }
                  <span aria-hidden="true" class="card-star">✧</span>
                </div>
                <h2>
                  <a [routerLink]="detailLink(row)">{{ title(row) }}</a>
                </h2>
                @if ($any(row).description) {
                  <p class="card-description">{{ $any(row).description }}</p>
                }
                @switch (kind()) {
                  @case ('games') {
                    <dl class="card-facts">
                      <div>
                        <dt>Бюджет подарка</dt>
                        <dd>{{ $any(row).budget | money }}</dd>
                      </div>
                      <div>
                        <dt>Дата обмена</dt>
                        <dd>{{ $any(row).exchangeDate | calendar }}</dd>
                      </div>
                    </dl>
                  }
                  @case ('participants') {
                    <p class="muted">{{ cell(row, 'game') }}</p>
                  }
                  @case ('wishes') {
                    <p class="muted">Для {{ cell(row, 'participant') }}</p>
                    <p class="price">{{ $any(row).estimatedPrice | money }}</p>
                    @if (link(row); as url) {
                      <a
                        class="external-link"
                        [href]="url"
                        target="_blank"
                        rel="noopener noreferrer"
                        >Ссылка на подарок ↗</a
                      >
                    }
                  }
                }
                <div class="card-actions">
                  <a mat-button [routerLink]="detailLink(row)">Подробнее ↗</a>
                  @if (canEdit(row)) {
                    <button mat-button (click)="edit(row)" [disabled]="mutating()">Изменить</button
                    ><button
                      mat-button
                      class="danger-text"
                      (click)="remove(row)"
                      [disabled]="mutating()"
                    >
                      Удалить
                    </button>
                  }
                </div>
              </article>
            }
          </div>
        }
      }
    </section>`,
})
export class ListPage {
  private readonly api = inject(Api);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroy = inject(DestroyRef);
  private readonly dialog = inject(MatDialog);
  private readonly snack = inject(MatSnackBar);
  readonly session = inject(Session);
  readonly labels = ENTITY_LABELS;
  readonly createLabels = CREATE_LABELS;
  readonly statusLabels = STATUS_LABELS;
  readonly statuses = ['Registration', 'Drawn', 'Completed'] as const;
  readonly kind = signal<Entity>('games');
  readonly rows = signal<Row[]>([]);
  readonly games = signal<Game[]>([]);
  readonly participants = signal<Participant[]>([]);
  readonly query = signal<Record<string, string>>({});
  readonly loading = signal(true);
  readonly error = signal('');
  readonly mutating = signal(false);
  readonly search = new FormControl('', { nonNullable: true });
  private readonly refresh = new Subject<void>();
  readonly columns = computed(() => COLUMNS[this.kind()]);
  readonly displayedColumns = computed(() => [...this.columns().map((c) => c.key), 'actions']);
  readonly view = computed(() => (this.query()['view'] === 'table' ? 'table' : 'cards'));
  readonly sort = computed(() => this.query()['sort'] || SORTS[this.kind()][0] || '');
  readonly sortKey = computed(() => this.sort().replace(/^-/, ''));
  readonly filtered = computed(() =>
    ['search', 'status', 'gameId', 'participantId'].some((key) => !!this.query()[key]),
  );
  readonly filterParticipants = computed(() =>
    this.participants().filter(
      (p) => !this.query()['gameId'] || p.gameId === this.query()['gameId'],
    ),
  );
  readonly subtitle = computed(() =>
    this.kind() === 'games'
      ? 'Ваши встречи, добрые традиции и будущие сюрпризы.'
      : this.kind() === 'participants'
        ? this.session.isAdmin()
          ? 'Люди, которые делают праздник особенным.'
          : 'Участники, доступные вашему аккаунту: вы и ваш получатель после жеребьёвки.'
        : this.kind() === 'wishes'
          ? 'Небольшие подсказки для большого сюрприза.'
          : 'Аккаунты участников. Создание доступно организатору.',
  );
  readonly emptyMessage = computed(() =>
    this.session.isAdmin()
      ? 'Добавьте первую запись с помощью кнопки выше.'
      : 'Организатор добавит вас в игру, и доступные данные появятся здесь.',
  );
  readonly sortOptions = computed(() =>
    SORTS[this.kind()].map((value) => ({
      value,
      label: (
        {
          title: 'Название: А → Я',
          '-title': 'Название: Я → А',
          budget: 'Бюджет: по возрастанию',
          '-budget': 'Бюджет: по убыванию',
          exchangeDate: 'Дата: сначала ближайшие',
          '-exchangeDate': 'Дата: сначала дальние',
          displayName: 'Имя: А → Я',
          '-displayName': 'Имя: Я → А',
          estimatedPrice: 'Цена: по возрастанию',
          '-estimatedPrice': 'Цена: по убыванию',
        } as Record<string, string>
      )[value],
    })),
  );
  constructor() {
    this.search.valueChanges
      .pipe(debounceTime(300), distinctUntilChanged(), takeUntilDestroyed())
      .subscribe((value) => this.patch({ search: value.trim() || null }));
    combineLatest([
      this.route.data,
      this.route.queryParamMap,
      this.refresh.pipe(startWith(undefined)),
    ])
      .pipe(
        switchMap(([data, params]) => {
          const kind = data['kind'] as Entity;
          this.kind.set(kind);
          const query: Record<string, string> = {};
          for (const key of ['search', 'status', 'gameId', 'participantId', 'sort', 'view']) {
            const value = params.get(key);
            if (value) query[key] = value;
          }
          if (!SORTS[kind].includes(query['sort'])) delete query['sort'];
          if (!this.statuses.includes(query['status'] as (typeof this.statuses)[number]))
            delete query['status'];
          this.query.set(query);
          this.search.setValue(query['search'] || '', { emitEvent: false });
          this.loading.set(true);
          this.error.set('');
          this.rows.set([]);
          const filters = Object.fromEntries(
            Object.entries(query).filter(([key]) =>
              (kind === 'games'
                ? ['search', 'status', 'sort']
                : kind === 'participants'
                  ? ['search', 'gameId', 'sort']
                  : ['search', 'gameId', 'participantId', 'sort']
              ).includes(key),
            ),
          );
          const rows: Observable<Row[]> =
            kind === 'games'
              ? this.api.games(filters)
              : kind === 'participants'
                ? this.api.participants(filters)
                : kind === 'wishes'
                  ? this.api.wishes(filters)
                  : this.api.accounts(query['search']);
          return forkJoin({
            rows,
            games:
              kind === 'participants' || kind === 'wishes' ? this.api.games() : of([] as Game[]),
            participants: kind === 'wishes' ? this.api.participants() : of([] as Participant[]),
          }).pipe(
            catchError((e) => {
              this.error.set(errorMessage(e));
              return of({
                rows: [] as Row[],
                games: [] as Game[],
                participants: [] as Participant[],
              });
            }),
          );
        }),
        takeUntilDestroyed(),
      )
      .subscribe((data) => {
        this.rows.set(data.rows);
        this.games.set(data.games);
        this.participants.set(data.participants);
        this.loading.set(false);
      });
  }
  readonly reload = () => this.refresh.next();
  patch(values: Record<string, string | null>) {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: values,
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }
  reset() {
    this.search.setValue('', { emitEvent: false });
    this.patch({ search: null, status: null, gameId: null, participantId: null });
  }
  sortTable(sort: Sort) {
    this.patch({ sort: (sort.direction === 'desc' ? '-' : '') + sort.active });
  }
  title(row: Row): string {
    return 'title' in row ? row.title : 'displayName' in row ? row.displayName : row.login;
  }
  detailLink(row: Row): string {
    return `/${this.kind()}/${row.id}`;
  }
  link(row: Row): string | null {
    return 'link' in row ? safeLink(row.link) : null;
  }
  cell(row: Row, key: string): string {
    if (key === 'game')
      return (
        this.games().find((g) => g.id === (row as Participant).gameId)?.title || 'Игра недоступна'
      );
    if (key === 'participant')
      return (
        this.participants().find((p) => p.id === (row as Wish).participantId)?.displayName ||
        'Участник недоступен'
      );
    if (key === 'role') return (row as Account).role === 'Admin' ? 'Организатор' : 'Участник';
    return (row as Account).login;
  }
  canEdit(row: Row): boolean {
    if (!this.session.isAdmin() || this.kind() === 'accounts') return false;
    if (this.kind() === 'games') return (row as Game).status === 'Registration';
    const gameId =
      this.kind() === 'participants'
        ? (row as Participant).gameId
        : this.participants().find((p) => p.id === (row as Wish).participantId)?.gameId;
    return this.games().find((g) => g.id === gameId)?.status === 'Registration';
  }
  edit(row?: Row) {
    if (this.kind() === 'games') {
      void this.router.navigate(['/games', row!.id, 'edit']);
      return;
    }
    this.dialog
      .open(EditorDialog, {
        data: {
          kind: this.kind(),
          id: row?.id,
          gameId: this.query()['gameId'],
          participantId: this.query()['participantId'],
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
  remove(row: Row) {
    if (this.mutating()) return;
    confirm(this.dialog, {
      title: `Удалить «${this.title(row)}»?`,
      message:
        this.kind() === 'games'
          ? 'Игра, её участники и все пожелания будут удалены. Отменить это действие нельзя.'
          : this.kind() === 'participants'
            ? 'Участник и его пожелания будут удалены. Отменить это действие нельзя.'
            : 'Пожелание будет удалено. Отменить это действие нельзя.',
      action: 'Удалить',
      danger: true,
    })
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe((ok) => {
        if (!ok || this.mutating()) return;
        this.mutating.set(true);
        const request =
          this.kind() === 'games'
            ? this.api.deleteGame(row.id)
            : this.kind() === 'participants'
              ? this.api.deleteParticipant(row.id)
              : this.api.deleteWish(row.id);
        request.pipe(takeUntilDestroyed(this.destroy)).subscribe({
          next: () => {
            this.mutating.set(false);
            toast(this.snack, 'Запись удалена');
            this.reload();
          },
          error: (e) => {
            this.mutating.set(false);
            toast(this.snack, errorMessage(e));
          },
        });
      });
  }
}
