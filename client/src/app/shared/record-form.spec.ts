import { beforeEach, afterEach, describe, it, expect } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { API_URL } from '../core/api';
import { RecordForm } from './record-form';
const game = {
  id: 'g1',
  title: 'Праздник',
  description: '',
  budget: 1000,
  exchangeDate: '2027-01-01',
  status: 'Registration',
  version: 1,
};
describe('Record editor write and verification', () => {
  let requests: HttpTestingController;
  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [RecordForm],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        provideNoopAnimations(),
        { provide: API_URL, useValue: '/api' },
      ],
    });
    requests = TestBed.inject(HttpTestingController);
  });
  afterEach(() => {
    requests.verify();
    TestBed.resetTestingModule();
  });
  it('retries only GET when a write succeeds but its confirmation read fails', () => {
    const fixture = TestBed.createComponent(RecordForm);
    fixture.componentRef.setInput('kind', 'games');
    fixture.detectChanges();
    const editor = fixture.componentInstance;
    editor.form.setValue({
      title: 'Праздник',
      description: '',
      budget: '1000',
      exchangeDate: '2027-01-01',
    });
    let saved = false;
    editor.saved.subscribe(() => (saved = true));
    editor.save();
    requests.expectOne('/api/games').flush(game);
    requests.expectOne('/api/games/g1').flush(null, { status: 503, statusText: 'Unavailable' });
    expect(editor.savedUnread()).toBe(true);
    expect(saved).toBe(false);
    editor.save();
    requests.expectNone('/api/games');
    editor.verifySaved();
    const verification = requests.expectOne('/api/games/g1');
    expect(verification.request.method).toBe('GET');
    verification.flush(game);
    expect(saved).toBe(true);
  });
  it('keeps entered data and the original version after a 409', () => {
    const fixture = TestBed.createComponent(RecordForm);
    fixture.componentRef.setInput('kind', 'games');
    fixture.componentRef.setInput('id', 'g1');
    fixture.detectChanges();
    requests.expectOne('/api/games/g1').flush(game);
    const editor = fixture.componentInstance;
    editor.form.controls['title'].setValue('Мой ввод');
    editor.save();
    const write = requests.expectOne('/api/games/g1');
    expect(write.request.body.version).toBe(1);
    write.flush({ title: 'Версия игры изменилась' }, { status: 409, statusText: 'Conflict' });
    expect(editor.conflict()).toBe(true);
    expect(editor.form.controls['title'].value).toBe('Мой ввод');
    expect(editor.saving()).toBe(false);
    requests.expectNone('/api/games/g1');
  });
});
