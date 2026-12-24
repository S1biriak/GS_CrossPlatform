import { describe, it, expect } from 'vitest';
import { FormControl, FormGroup } from '@angular/forms';
import { HttpErrorResponse } from '@angular/common/http';
import {
  money,
  calendarDate,
  httpLink,
  nonBlank,
  safeLink,
  applyServerErrors,
  errorMessage,
} from './validation';
import { safeReturnUrl } from './session';
import { MoneyPipe, CalendarPipe } from '../shared/ui';
describe('Contract validation', () => {
  it.each(['0.01', '1', '1000000000', '15,25'])('accepts valid budget %s', (value) =>
    expect(money(true, true)(new FormControl(value))).toBeNull(),
  );
  it.each(['0', '-1', '1.001', '1e3', '1,222', '1000000000.01', ' ', 'NaN'])(
    'rejects invalid budget %s',
    (value) => expect(money(true, true)(new FormControl(value))).not.toBeNull(),
  );
  it('keeps an unknown price distinct from zero', () => {
    expect(money(false)(new FormControl(''))).toBeNull();
    expect(money(false)(new FormControl('0'))).toBeNull();
    expect(new MoneyPipe().transform(null)).toBe('Не указана');
    expect(new MoneyPipe().transform(0)).toBe('0');
  });
  it.each(['2028-02-29', '2020-01-01', '2027-12-31'])('accepts calendar date %s', (value) =>
    expect(calendarDate(new FormControl(value))).toBeNull(),
  );
  it.each(['2027-02-29', '2026-04-31', '2026-13-01', '0000-01-01', '2026-1-1', ''])(
    'rejects invalid calendar date %s',
    (value) => expect(calendarDate(new FormControl(value))).not.toBeNull(),
  );
  it('formats the calendar day without timezone drift', () =>
    expect(new CalendarPipe().transform('2027-01-01')).toContain('1 января 2027'));
  it.each([
    'javascript:alert(1)',
    'data:text/html,test',
    'file:///etc/hosts',
    '/relative',
    'ftp://example.com',
  ])('rejects unsafe link %s', (value) => {
    expect(safeLink(value)).toBeNull();
    expect(httpLink(new FormControl(value))).not.toBeNull();
  });
  it('accepts absolute HTTP(S) links and an optional empty link', () => {
    expect(safeLink('https://example.com/gift')).toBe('https://example.com/gift');
    expect(safeLink('http://example.com')).toBeTruthy();
    expect(httpLink(new FormControl(''))).toBeNull();
  });
  it('rejects whitespace names', () =>
    expect(nonBlank(new FormControl('   '))).toEqual({ required: true }));
  it('maps case-insensitive server fields onto the form', () => {
    const form = new FormGroup({ title: new FormControl('title') });
    applyServerErrors(
      form,
      new HttpErrorResponse({
        status: 400,
        error: { errors: { Title: ['Слишком длинное название'] } },
      }),
    );
    expect(form.controls.title.errors?.['server']).toContain('Слишком длинное');
    expect(form.controls.title.touched).toBe(true);
  });
  it('handles empty non-JSON error bodies', () => {
    for (const status of [0, 400, 401, 403, 404, 409, 500])
      expect(errorMessage(new HttpErrorResponse({ status }))).toBeTruthy();
  });
  it.each([
    'https://evil.example',
    '//evil.example',
    '/\\evil.example',
    '/login?returnUrl=/games',
    null,
  ])('constrains return URL %s', (url) => expect(safeReturnUrl(url)).toBe('/games'));
  it('preserves an internal detail URL and query', () =>
    expect(safeReturnUrl('/games/123?view=table')).toBe('/games/123?view=table'));
});
