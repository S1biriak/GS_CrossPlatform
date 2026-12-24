import {
  Component,
  DestroyRef,
  EventEmitter,
  inject,
  Input,
  OnInit,
  Output,
  signal,
} from '@angular/core';
import {
  FormControl,
  FormGroup,
  ReactiveFormsModule,
  ValidatorFn,
  Validators,
} from '@angular/forms';
import { HttpErrorResponse } from '@angular/common/http';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { forkJoin, Observable, of, switchMap, finalize, map, tap } from 'rxjs';
import { Api } from '../core/api';
import { Account, Entity, Game, Participant, Row, Wish } from '../core/models';
import {
  applyServerErrors,
  calendarDate,
  errorMessage,
  fieldError,
  httpLink,
  money,
  nonBlank,
} from '../core/validation';
import { UI, confirm, toast } from './ui';
import { MAT_DIALOG_DATA, MatDialog, MatDialogRef } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';

interface Field {
  key: string;
  label: string;
  type: 'text' | 'password' | 'textarea' | 'money' | 'date' | 'select';
  options?: { id: string; label: string }[];
  hint?: string;
  max?: number;
}
export const CREATE_LABELS: Record<Entity, string> = {
  games: 'Создать игру',
  participants: 'Добавить участника',
  wishes: 'Добавить пожелание',
  accounts: 'Создать аккаунт',
};
@Component({
  selector: 'app-record-form',
  imports: [...UI, ReactiveFormsModule],
  template: ` <app-state [loading]="loading()" [error]="loadError()" [retry]="reload" />
    @if (!loading() && !loadError()) {
      @if (locked()) {
        <p class="notice" role="status">После жеребьёвки данные доступны только для чтения.</p>
      }
      @if (kind === 'accounts') {
        <p class="notice">
          Новый аккаунт получит роль «Участник». Передайте ему логин и пароль лично.
        </p>
      }
      <form [formGroup]="form" (ngSubmit)="save()" novalidate class="record-form">
        @for (field of fields; track field.key) {
          <mat-form-field appearance="outline">
            <mat-label>{{ field.label }}</mat-label>
            @switch (field.type) {
              @case ('select') {
                <mat-select [formControlName]="field.key">
                  @for (option of field.options; track option.id) {
                    <mat-option [value]="option.id">{{ option.label }}</mat-option>
                  }
                </mat-select>
              }
              @case ('textarea') {
                <textarea
                  matInput
                  [formControlName]="field.key"
                  rows="3"
                  [attr.maxlength]="field.max"
                ></textarea>
              }
              @default {
                <input
                  matInput
                  [type]="
                    field.type === 'password'
                      ? showPassword()
                        ? 'text'
                        : 'password'
                      : field.type === 'date'
                        ? 'date'
                        : 'text'
                  "
                  [formControlName]="field.key"
                  [attr.inputmode]="field.type === 'money' ? 'decimal' : null"
                  [attr.maxlength]="field.max"
                  [attr.autocomplete]="field.type === 'password' ? 'new-password' : 'off'"
                />
                @if (field.type === 'password') {
                  <button
                    mat-button
                    matSuffix
                    type="button"
                    (click)="showPassword.set(!showPassword())"
                    [attr.aria-label]="showPassword() ? 'Скрыть пароль' : 'Показать пароль'"
                  >
                    {{ showPassword() ? 'Скрыть' : 'Показать' }}
                  </button>
                }
              }
            }
            @if (field.hint) {
              <mat-hint>{{ field.hint }}</mat-hint>
            }
            <mat-error>{{ fieldError(form.get(field.key)) }}</mat-error>
          </mat-form-field>
        }
        @if (priceWarning()) {
          <p class="notice">Цена выше бюджета игры. Это допустимо, пожелание можно сохранить.</p>
        }
        @if (error()) {
          <div class="form-error" role="alert">{{ error() }}</div>
        }
        @if (savedUnread()) {
          <button mat-stroked-button type="button" [disabled]="saving()" (click)="verifySaved()">
            Повторить чтение сохранённой записи
          </button>
        }
        @if (conflict()) {
          <button
            mat-stroked-button
            type="button"
            [disabled]="saving()"
            (click)="refreshAfterConflict()"
          >
            Загрузить актуальные данные
          </button>
        }
        <div class="form-actions">
          <button mat-flat-button type="submit" [disabled]="saving() || locked() || savedUnread()">
            {{ saving() ? 'Сохраняем…' : id ? 'Сохранить изменения' : createLabels[kind] }}</button
          ><button mat-button type="button" [disabled]="saving()" (click)="cancelled.emit()">
            Отмена
          </button>
        </div>
      </form>
    }`,
})
export class RecordForm implements OnInit {
  @Input({ required: true }) kind!: Entity;
  @Input() id = '';
  @Input() gameId = '';
  @Input() participantId = '';
  @Output() saved = new EventEmitter<Row>();
  @Output() cancelled = new EventEmitter<void>();
  @Output() busy = new EventEmitter<boolean>();
  private readonly api = inject(Api);
  private readonly destroy = inject(DestroyRef);
  private readonly dialog = inject(MatDialog);
  private readonly snack = inject(MatSnackBar);
  readonly loading = signal(true);
  readonly loadError = signal('');
  readonly error = signal('');
  readonly saving = signal(false);
  readonly conflict = signal(false);
  readonly locked = signal(false);
  readonly showPassword = signal(false);
  readonly createLabels = CREATE_LABELS;
  readonly fieldError = fieldError;
  form = new FormGroup<Record<string, FormControl<string>>>({});
  fields: Field[] = [];
  private record: Row | null = null;
  private games: Game[] = [];
  private participants: Participant[] = [];
  private lastWritten: Row | null = null;
  readonly savedUnread = signal(false);
  ngOnInit() {
    this.load();
  }
  readonly reload = () => this.load();
  private load() {
    this.loading.set(true);
    this.loadError.set('');
    this.error.set('');
    this.conflict.set(false);
    const record$: Observable<Row | null> = !this.id
      ? of(null)
      : this.kind === 'games'
        ? this.api.game(this.id)
        : this.kind === 'participants'
          ? this.api.participant(this.id)
          : this.api.wish(this.id);
    forkJoin({
      record: record$,
      games:
        this.kind === 'participants' || this.kind === 'wishes'
          ? this.api.games()
          : of([] as Game[]),
      accounts:
        this.kind === 'participants' && !this.id ? this.api.accounts() : of([] as Account[]),
      participants: this.kind === 'wishes' ? this.api.participants() : of([] as Participant[]),
    })
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: ({ record, games, accounts, participants }) => {
          this.record = record;
          this.games = games;
          this.participants = participants;
          this.buildForm(accounts);
          this.loading.set(false);
        },
        error: (e) => {
          this.loadError.set(errorMessage(e));
          this.loading.set(false);
        },
      });
  }
  private buildForm(accounts: Account[]) {
    const controls: Record<string, FormControl<string>> = {};
    this.fields = [];
    this.locked.set(false);
    const add = (field: Field, value: string, validators: ValidatorFn[] = [], disabled = false) => {
      this.fields.push(field);
      controls[field.key] = new FormControl({ value, disabled }, { nonNullable: true, validators });
    };
    if (this.kind === 'games') {
      const g = this.record as Game | null;
      this.locked.set(!!g && g.status !== 'Registration');
      add({ key: 'title', label: 'Название игры', type: 'text', max: 120 }, g?.title || '', [
        nonBlank,
        Validators.maxLength(120),
      ]);
      add(
        { key: 'description', label: 'Описание', type: 'textarea', max: 2000 },
        g?.description || '',
        [Validators.maxLength(2000)],
      );
      add(
        {
          key: 'budget',
          label: 'Бюджет подарка',
          type: 'money',
          hint: 'Больше нуля, до двух знаков после запятой',
        },
        g ? String(g.budget) : '',
        [money(true, true)],
      );
      add({ key: 'exchangeDate', label: 'Дата обмена', type: 'date' }, g?.exchangeDate || '', [
        calendarDate,
      ]);
    } else if (this.kind === 'participants') {
      const p = this.record as Participant | null;
      if (p) this.locked.set(this.games.find((g) => g.id === p.gameId)?.status !== 'Registration');
      if (!p) {
        add(
          {
            key: 'gameId',
            label: 'Игра',
            type: 'select',
            options: this.games
              .filter((g) => g.status === 'Registration')
              .map((g) => ({ id: g.id, label: g.title })),
          },
          this.gameId,
          [Validators.required],
        );
        add(
          {
            key: 'userAccountId',
            label: 'Аккаунт',
            type: 'select',
            options: accounts.map((a) => ({ id: a.id, label: a.login })),
          },
          '',
          [Validators.required],
        );
      }
      add(
        { key: 'displayName', label: 'Имя участника', type: 'text', max: 100 },
        p?.displayName || '',
        [nonBlank, Validators.maxLength(100)],
      );
    } else if (this.kind === 'wishes') {
      const w = this.record as Wish | null;
      const eligible = this.participants.filter(
        (p) =>
          this.games.some((g) => g.id === p.gameId && g.status === 'Registration') ||
          p.id === w?.participantId,
      );
      if (w)
        this.locked.set(
          this.games.find(
            (g) => g.id === this.participants.find((p) => p.id === w.participantId)?.gameId,
          )?.status !== 'Registration',
        );
      add(
        {
          key: 'participantId',
          label: 'Участник',
          type: 'select',
          options: eligible
            .filter((p) => !this.gameId || p.gameId === this.gameId)
            .map((p) => ({
              id: p.id,
              label: `${p.displayName} · ${this.games.find((g) => g.id === p.gameId)?.title || ''}`,
            })),
        },
        w?.participantId || this.participantId,
        [Validators.required],
        !!w,
      );
      add({ key: 'title', label: 'Название пожелания', type: 'text', max: 120 }, w?.title || '', [
        nonBlank,
        Validators.maxLength(120),
      ]);
      add(
        { key: 'description', label: 'Описание', type: 'textarea', max: 2000 },
        w?.description || '',
        [Validators.maxLength(2000)],
      );
      add(
        {
          key: 'link',
          label: 'Ссылка на подарок',
          type: 'text',
          max: 2048,
          hint: 'Необязательно, полный адрес http:// или https://',
        },
        w?.link || '',
        [httpLink, Validators.maxLength(2048)],
      );
      add(
        {
          key: 'estimatedPrice',
          label: 'Примерная цена',
          type: 'money',
          hint: 'Оставьте пустым, если цена неизвестна',
        },
        w?.estimatedPrice == null ? '' : String(w.estimatedPrice),
        [money(false)],
      );
    } else {
      add(
        {
          key: 'login',
          label: 'Логин',
          type: 'text',
          max: 80,
          hint: '3–80 латинских букв, цифр, _, . или -',
        },
        '',
        [
          Validators.required,
          Validators.minLength(3),
          Validators.maxLength(80),
          Validators.pattern(/^[A-Za-z0-9_.-]+$/),
        ],
      );
      add(
        { key: 'password', label: 'Пароль', type: 'password', max: 128, hint: '12–128 символов' },
        '',
        [nonBlank, Validators.minLength(12), Validators.maxLength(128)],
      );
    }
    this.form = new FormGroup(controls);
    if (this.locked()) this.form.disable();
  }
  priceWarning(): boolean {
    if (this.kind !== 'wishes') return false;
    const p = this.participants.find((p) => p.id === this.form.get('participantId')?.value);
    const g = this.games.find((g) => g.id === p?.gameId);
    return !!g && Number(this.form.get('estimatedPrice')?.value.replace(',', '.')) > g.budget;
  }
  refreshAfterConflict() {
    confirm(this.dialog, {
      title: 'Загрузить актуальные данные?',
      message: 'Введённые в этой форме изменения будут заменены данными с сервера.',
      action: 'Загрузить',
    })
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe((ok) => {
        if (ok) this.load();
      });
  }
  save() {
    if (this.saving() || this.locked() || this.savedUnread()) return;
    this.form.markAllAsTouched();
    if (this.form.invalid) return;
    const v = this.form.getRawValue();
    const text = (key: string) => (v[key] || '').trim();
    let request: Observable<Row>;
    if (this.kind === 'games') {
      const body = {
        title: text('title'),
        description: text('description') || null,
        budget: Number(text('budget').replace(',', '.')),
        exchangeDate: v['exchangeDate'],
        ...(this.id ? { version: (this.record as Game).version } : {}),
      };
      request = this.id ? this.api.updateGame(this.id, body) : this.api.createGame(body);
    } else if (this.kind === 'participants') {
      request = this.id
        ? this.api.updateParticipant(this.id, text('displayName'))
        : this.api.createParticipant({
            gameId: v['gameId'],
            userAccountId: v['userAccountId'],
            displayName: text('displayName'),
          });
    } else if (this.kind === 'wishes') {
      const body = {
        participantId: v['participantId'],
        title: text('title'),
        description: text('description') || null,
        link: text('link') || null,
        estimatedPrice:
          text('estimatedPrice') === '' ? null : Number(text('estimatedPrice').replace(',', '.')),
      };
      request = this.id ? this.api.updateWish(this.id, body) : this.api.createWish(body);
    } else {
      request = this.api.createAccount({ login: text('login'), password: v['password'] });
    }
    this.lastWritten = null;
    this.execute(
      request.pipe(
        tap((row) => {
          this.lastWritten = row;
          this.form.get('password')?.reset('');
        }),
        switchMap((row) => this.readBack(row)),
      ),
    );
  }
  private readBack(row: Row): Observable<Row> {
    if (this.kind === 'games') return this.api.game(row.id);
    if (this.kind === 'participants') return this.api.participant(row.id);
    if (this.kind === 'wishes') return this.api.wish(row.id);
    return this.api.accounts().pipe(
      map((accounts) => {
        const saved = accounts.find((a) => a.id === row.id);
        if (!saved) throw new Error('Созданный аккаунт не найден');
        return saved;
      }),
    );
  }
  verifySaved() {
    if (this.lastWritten && !this.saving()) this.execute(this.readBack(this.lastWritten));
  }
  private execute(request: Observable<Row>) {
    this.saving.set(true);
    this.busy.emit(true);
    this.error.set('');
    this.conflict.set(false);
    request
      .pipe(
        takeUntilDestroyed(this.destroy),
        finalize(() => {
          this.saving.set(false);
          this.busy.emit(false);
        }),
      )
      .subscribe({
        next: (row) => {
          this.form.get('password')?.reset('');
          toast(this.snack, 'Данные сохранены');
          this.saved.emit(row);
        },
        error: (e) => {
          if (this.lastWritten) {
            this.savedUnread.set(true);
            this.form.disable();
            this.error.set(
              'Сервер принял изменения, но перечитать запись не удалось. Повторите чтение: повторная запись не будет отправлена.',
            );
          } else {
            this.error.set(applyServerErrors(this.form, e));
            this.conflict.set(e instanceof HttpErrorResponse && e.status === 409 && !!this.id);
          }
        },
      });
  }
}
export interface EditorData {
  kind: Entity;
  id?: string;
  gameId?: string;
  participantId?: string;
}
@Component({
  imports: [...UI, RecordForm],
  template: `<h2 mat-dialog-title>{{ data.id ? 'Редактирование' : labels[data.kind] }}</h2>
    <mat-dialog-content
      ><app-record-form
        [kind]="data.kind"
        [id]="data.id || ''"
        [gameId]="data.gameId || ''"
        [participantId]="data.participantId || ''"
        (saved)="ref.close($event)"
        (cancelled)="ref.close()"
        (busy)="ref.disableClose = $event"
    /></mat-dialog-content>`,
})
export class EditorDialog {
  readonly data = inject<EditorData>(MAT_DIALOG_DATA);
  readonly ref = inject(MatDialogRef<EditorDialog>);
  readonly labels = CREATE_LABELS;
}
