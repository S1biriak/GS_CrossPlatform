import { Component, inject } from '@angular/core';
import { ActivatedRoute, Routes } from '@angular/router';
import { authGuard, adminGuard, Session } from './core/session';
import { UI } from './shared/ui';
@Component({
  imports: UI,
  template: `<section class="state error-page">
    <span class="eyebrow">{{ forbidden ? '403' : '404' }}</span>
    <h1>{{ forbidden ? 'Недостаточно прав' : 'Такой страницы нет' }}</h1>
    <p>
      {{
        forbidden
          ? 'Эта страница доступна только организатору.'
          : 'Возможно, адрес изменился или в нём есть опечатка.'
      }}
    </p>
    <a mat-flat-button [routerLink]="session.account() ? '/games' : '/login'">{{
      session.account() ? 'К играм' : 'На страницу входа'
    }}</a>
  </section>`,
})
class ErrorPage {
  readonly session = inject(Session);
  readonly forbidden = inject(ActivatedRoute).snapshot.data['forbidden'];
}
export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'games' },
  {
    path: 'login',
    title: 'Вход · Тайный Санта',
    loadComponent: () => import('./pages/login').then((m) => m.LoginPage),
  },
  {
    path: 'games',
    title: 'Игры · Тайный Санта',
    canActivate: [authGuard],
    data: { kind: 'games' },
    loadComponent: () => import('./pages/list').then((m) => m.ListPage),
  },
  {
    path: 'games/new',
    title: 'Новая игра · Тайный Санта',
    canActivate: [authGuard, adminGuard],
    loadComponent: () => import('./pages/detail').then((m) => m.GameFormPage),
  },
  {
    path: 'games/:id/edit',
    title: 'Редактирование · Тайный Санта',
    canActivate: [authGuard, adminGuard],
    loadComponent: () => import('./pages/detail').then((m) => m.GameFormPage),
  },
  {
    path: 'games/:id/recipient',
    title: 'Мой получатель · Тайный Санта',
    canActivate: [authGuard],
    loadComponent: () => import('./pages/recipient').then((m) => m.RecipientPage),
  },
  {
    path: 'games/:id',
    title: 'Игра · Тайный Санта',
    canActivate: [authGuard],
    data: { kind: 'games' },
    loadComponent: () => import('./pages/detail').then((m) => m.DetailPage),
  },
  {
    path: 'participants',
    title: 'Участники · Тайный Санта',
    canActivate: [authGuard],
    data: { kind: 'participants' },
    loadComponent: () => import('./pages/list').then((m) => m.ListPage),
  },
  {
    path: 'participants/:id',
    title: 'Участник · Тайный Санта',
    canActivate: [authGuard],
    data: { kind: 'participants' },
    loadComponent: () => import('./pages/detail').then((m) => m.DetailPage),
  },
  {
    path: 'wishes',
    title: 'Пожелания · Тайный Санта',
    canActivate: [authGuard],
    data: { kind: 'wishes' },
    loadComponent: () => import('./pages/list').then((m) => m.ListPage),
  },
  {
    path: 'wishes/:id',
    title: 'Пожелание · Тайный Санта',
    canActivate: [authGuard],
    data: { kind: 'wishes' },
    loadComponent: () => import('./pages/detail').then((m) => m.DetailPage),
  },
  {
    path: 'accounts',
    title: 'Аккаунты · Тайный Санта',
    canActivate: [authGuard, adminGuard],
    data: { kind: 'accounts' },
    loadComponent: () => import('./pages/list').then((m) => m.ListPage),
  },
  {
    path: 'reports',
    title: 'Отчёты · Тайный Санта',
    canActivate: [authGuard],
    loadComponent: () => import('./pages/reports').then((m) => m.ReportsPage),
  },
  {
    path: 'forbidden',
    title: 'Нет доступа · Тайный Санта',
    data: { forbidden: true },
    component: ErrorPage,
  },
  { path: '**', title: 'Страница не найдена · Тайный Санта', component: ErrorPage },
];
