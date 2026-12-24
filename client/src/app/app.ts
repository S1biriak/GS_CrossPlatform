import { Component, inject } from '@angular/core';
import { RouterLinkActive, RouterOutlet } from '@angular/router';
import { Session } from './core/session';
import { UI } from './shared/ui';
@Component({
  selector: 'app-root',
  imports: [...UI, RouterOutlet, RouterLinkActive],
  templateUrl: './app.html',
  styleUrl: './app.scss',
})
export class App {
  readonly session = inject(Session);
  readonly navigation = [
    { path: '/games', label: 'Игры', number: '01' },
    { path: '/participants', label: 'Участники', number: '02' },
    { path: '/wishes', label: 'Пожелания', number: '03' },
    { path: '/reports', label: 'Отчёты', number: '04' },
  ];
}
