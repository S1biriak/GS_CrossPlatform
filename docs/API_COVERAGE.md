# Покрытие API клиентом

| № | Метод и путь | Место в интерфейсе и действие | Роль |
| --- | --- | --- | --- |
| 1 | `POST /api/auth/login` | Отправка формы входа | Гость |
| 2 | `GET /api/me` | Восстановление/проверка сессии, данные аккаунта в header | User, Admin |
| 3 | `GET /api/accounts?search=…` | Список и поиск аккаунтов, выбор аккаунта для участника | Admin |
| 4 | `POST /api/accounts` | Создание аккаунта User | Admin |
| 5 | `GET /api/games?search=…&status=…&sort=…` | Список, поиск, статус и сортировка игр | User, Admin |
| 6 | `GET /api/games/{id}` | Подробности игры, подготовка редактирования | User, Admin |
| 7 | `POST /api/games` | Создание игры | Admin |
| 8 | `PUT /api/games/{id}` | Сохранение формы игры с `version` | Admin |
| 9 | `DELETE /api/games/{id}` | Подтверждённое удаление игры | Admin |
| 10 | `POST /api/games/{id}/draw` | Проведение жеребьёвки | Admin |
| 11 | `POST /api/games/{id}/complete` | Завершение разыгранной игры | Admin |
| 12 | `GET /api/participants?gameId=…&search=…&sort=…` | Список и инструменты поиска участников | User, Admin |
| 13 | `GET /api/participants/{id}` | Подробности участника, подготовка редактирования | User, Admin |
| 14 | `POST /api/participants` | Добавление участника в игру | Admin |
| 15 | `PUT /api/participants/{id}` | Изменение отображаемого имени | Admin |
| 16 | `DELETE /api/participants/{id}` | Подтверждённое удаление участника | Admin |
| 17 | `GET /api/wishes?gameId=…&participantId=…&search=…&sort=…` | Список и инструменты поиска пожеланий | User, Admin |
| 18 | `GET /api/wishes/{id}` | Подробности пожелания, подготовка редактирования | User, Admin |
| 19 | `POST /api/wishes` | Создание пожелания | Admin |
| 20 | `PUT /api/wishes/{id}` | Сохранение изменений пожелания | Admin |
| 21 | `DELETE /api/wishes/{id}` | Подтверждённое удаление пожелания | Admin |
| 22 | `GET /api/me/games/{id}/recipient` | Страница «Мой получатель» | Участвующий аккаунт |
| 23 | `GET /api/reports/games` | Общий отчёт по доступным играм | User, Admin |
| 24 | `GET /api/reports/games/{id}/readiness` | Отчёт готовности выбранной игры | User, Admin |
| 25 | `GET /api/reports/games/{id}/budget` | Бюджетный отчёт выбранной игры | User, Admin |


Маршруты и DTO: `client/src/app/core/api.ts`, вход и текущий аккаунт: `client/src/app/core/session.ts`. Списки находятся в `pages/list.ts`, подробности и переходы статусов — в `pages/detail.ts`, персональный получатель — в `pages/recipient.ts`, отчёты — в `pages/reports.ts`, общие формы — в `shared/record-form.ts`.

Сквозной тест `client/e2e/application.spec.ts` выполняет эти операции через интерфейс настоящего API и проверяет набор HTTP-методов и маршрутов. Данные и секреты теста изолированы от рабочей базы. Запуск: `cd client && npm run test:e2e`.
