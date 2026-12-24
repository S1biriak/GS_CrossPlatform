import { AbstractControl, FormGroup, ValidationErrors, ValidatorFn } from '@angular/forms';
import { HttpErrorResponse } from '@angular/common/http';

export const nonBlank: ValidatorFn = (control) =>
  typeof control.value === 'string' && control.value.trim().length ? null : { required: true };
export const money =
  (required: boolean, positive = false): ValidatorFn =>
  (control) => {
    const value = String(control.value ?? '').trim();
    if (!value) return required ? { required: true } : null;
    if (!/^\d+(?:[.,]\d{1,2})?$/.test(value)) return { money: true };
    const number = Number(value.replace(',', '.'));
    return number > 1e9 || (positive && number <= 0) ? { money: true } : null;
  };
export const calendarDate: ValidatorFn = (control) => {
  const value = String(control.value || '');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return { date: true };
  const date = new Date(`${value}T12:00:00Z`);
  return Number.isNaN(date.getTime()) ||
    date.toISOString().slice(0, 10) !== value ||
    value.startsWith('0000')
    ? { date: true }
    : null;
};
export function safeLink(value: string | null | undefined): string | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    return ['http:', 'https:'].includes(url.protocol) ? url.href : null;
  } catch {
    return null;
  }
}
export const httpLink: ValidatorFn = (control) =>
  !control.value || safeLink(control.value) ? null : { url: true };
export function fieldError(control: AbstractControl | null): string {
  const errors: ValidationErrors = control?.errors || {};
  if (errors['server']) return String(errors['server']);
  if (errors['required']) return 'Заполните поле';
  if (errors['maxlength']) return `Не более ${errors['maxlength'].requiredLength} символов`;
  if (errors['minlength']) return `Не менее ${errors['minlength'].requiredLength} символов`;
  if (errors['money'])
    return 'Введите допустимую сумму до 1 000 000 000, максимум 2 знака после запятой';
  if (errors['date']) return 'Введите корректную календарную дату';
  if (errors['url']) return 'Нужна полная ссылка http:// или https://';
  if (errors['pattern']) return 'Используйте латинские буквы, цифры, точку, дефис или _';
  return 'Проверьте значение';
}
export function errorMessage(error: unknown): string {
  if (!(error instanceof HttpErrorResponse))
    return 'Не удалось выполнить запрос. Попробуйте ещё раз.';
  if (error.status === 0)
    return 'Нет связи с сервером. Проверьте, что сервер запущен, и повторите запрос.';
  if (error.status === 401) return 'Сессия истекла. Войдите снова.';
  if (error.status === 403) return 'У вас нет прав на это действие.';
  if (error.status === 404) return 'Запись не найдена или недоступна.';
  if (error.status >= 500) return 'Ошибка сервера. Попробуйте повторить запрос позже.';
  return typeof error.error?.title === 'string'
    ? error.error.title
    : 'Не удалось сохранить данные. Проверьте форму и повторите действие.';
}
export function applyServerErrors(form: FormGroup, error: unknown): string {
  if (error instanceof HttpErrorResponse && error.status === 400 && error.error?.errors) {
    for (const [key, messages] of Object.entries(error.error.errors)) {
      const name = Object.keys(form.controls).find(
        (name) => name.toLowerCase() === key.replace(/^\$\./, '').toLowerCase(),
      );
      if (name) {
        const control = form.controls[name];
        control.setErrors({
          server: Array.isArray(messages) ? messages.join(' ') : String(messages),
        });
        control.markAsTouched();
      }
    }
  }
  return errorMessage(error);
}
