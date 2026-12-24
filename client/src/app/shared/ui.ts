import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import { Component, inject, Input, Pipe, PipeTransform } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MAT_DIALOG_DATA, MatDialog, MatDialogModule } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatTableModule } from '@angular/material/table';
import { MatSortModule } from '@angular/material/sort';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MatMenuModule } from '@angular/material/menu';
import { GameStatus, STATUS_LABELS } from '../core/models';

@Pipe({ name: 'money' })
export class MoneyPipe implements PipeTransform {
  transform(value: number | null | undefined): string {
    return value == null
      ? 'Не указана'
      : new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 2 }).format(value);
  }
}
@Pipe({ name: 'calendar' })
export class CalendarPipe implements PipeTransform {
  transform(value: string | null | undefined): string {
    if (!value) return '—';
    return new Intl.DateTimeFormat('ru-RU', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
      timeZone: 'UTC',
    }).format(new Date(`${value.slice(0, 10)}T12:00:00Z`));
  }
}
@Component({
  selector: 'app-status',
  template: '<span class="status" [class]="status">{{ labels[status] }}</span>',
})
export class StatusComponent {
  @Input({ required: true }) status!: GameStatus;
  readonly labels = STATUS_LABELS;
}
@Component({
  selector: 'app-state',
  imports: [MatButtonModule, MatProgressBarModule],
  template: `@if (loading) {
      <mat-progress-bar mode="indeterminate" aria-label="Загрузка данных" />
      <p class="loading-text" role="status">Загружаем данные…</p>
    }
    @if (error && !loading) {
      <div class="state error-state" role="alert">
        <span class="state-symbol" aria-hidden="true">!</span>
        <h2>Не удалось загрузить данные</h2>
        <p>{{ error }}</p>
        <button mat-stroked-button (click)="retry()">Повторить запрос</button>
      </div>
    }
    @if (!loading && !error && empty) {
      <div class="state">
        <span class="state-symbol" aria-hidden="true">✧</span>
        <h2>{{ filtered ? 'Ничего не найдено' : 'Здесь пока пусто' }}</h2>
        <p>{{ filtered ? 'Попробуйте изменить поиск или сбросить фильтры.' : message }}</p>
      </div>
    }`,
})
export class StateComponent {
  @Input() loading = false;
  @Input() error = '';
  @Input() empty = false;
  @Input() filtered = false;
  @Input() message = 'Записи появятся здесь после добавления.';
  @Input() retry: () => void = () => {};
}
@Component({
  imports: [MatDialogModule, MatButtonModule],
  template: `<h2 mat-dialog-title>{{ data.title }}</h2>
    <mat-dialog-content
      ><p>{{ data.message }}</p></mat-dialog-content
    ><mat-dialog-actions align="end"
      ><button mat-button [mat-dialog-close]="false">Отмена</button
      ><button
        mat-flat-button
        [mat-dialog-close]="true"
        [class.danger]="data.danger"
        cdkFocusInitial
      >
        {{ data.action || 'Подтвердить' }}
      </button></mat-dialog-actions
    >`,
})
export class ConfirmDialog {
  readonly data = inject<{ title: string; message: string; action?: string; danger?: boolean }>(
    MAT_DIALOG_DATA,
  );
}
export function confirm(
  dialog: MatDialog,
  data: { title: string; message: string; action?: string; danger?: boolean },
) {
  return dialog
    .open(ConfirmDialog, { data, width: '460px', maxWidth: 'calc(100vw - 32px)' })
    .afterClosed();
}
export function toast(snack: MatSnackBar, text: string) {
  snack.open(text, 'Закрыть', { duration: 5000, politeness: 'polite' });
}
export const UI = [
  CommonModule,
  RouterLink,
  MatButtonModule,
  MatFormFieldModule,
  MatInputModule,
  MatSelectModule,
  MatDialogModule,
  MatProgressBarModule,
  MatTableModule,
  MatSortModule,
  MatButtonToggleModule,
  MatMenuModule,
  MoneyPipe,
  CalendarPipe,
  StatusComponent,
  StateComponent,
];
