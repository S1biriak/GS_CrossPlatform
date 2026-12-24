import { test, expect, Page, Locator } from '@playwright/test';
import { readFileSync } from 'node:fs';
const credentials = () =>
  JSON.parse(readFileSync('.e2e-data/credentials.json', 'utf8')) as {
    login: string;
    password: string;
    userPassword: string;
  };
async function choose(page: Page, scope: Page | Locator, label: string, option: string | RegExp) {
  await scope.getByRole('combobox', { name: label, exact: true }).click();
  await page.getByRole('option', { name: option, exact: typeof option === 'string' }).click();
}
async function login(page: Page, login: string, password: string) {
  await page.goto('/login');
  await page.getByLabel('Логин', { exact: true }).fill(login);
  await page.getByLabel('Пароль', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Войти', exact: true }).click();
  await expect(page).toHaveURL(/\/games$/);
}
async function createGame(page: Page, title: string) {
  await page.goto('/games/new');
  await page.getByLabel('Название игры', { exact: true }).fill(title);
  await page.getByLabel('Описание', { exact: true }).fill('Подарки, внимание и добрые традиции.');
  await page.getByLabel('Бюджет подарка', { exact: true }).fill('2500,50');
  await page.getByLabel('Дата обмена', { exact: true }).fill('2027-01-15');
  await page.getByRole('button', { name: 'Создать игру', exact: true }).click();
  await expect(page).toHaveURL(/\/games\/[a-f0-9-]+$/);
  await expect(page.getByRole('heading', { name: title, exact: true })).toBeVisible();
  return page.url().split('/').pop()!;
}
async function confirmAction(page: Page, button: string) {
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: button, exact: true }).click();
  await expect(dialog).not.toBeVisible();
}
async function addParticipant(page: Page, account: string, name: string) {
  await page.getByRole('button', { name: '+ Добавить участника', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await choose(page, dialog, 'Аккаунт', account);
  await dialog.getByLabel('Имя участника', { exact: true }).fill(name);
  await dialog.getByRole('button', { name: 'Добавить участника', exact: true }).click();
  await expect(dialog).not.toBeVisible();
  await expect(page.getByRole('heading', { name, exact: true })).toBeVisible();
}
async function addWish(page: Page, title: string, price: string) {
  await page.getByRole('button', { name: '+ Добавить пожелание', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Название пожелания', { exact: true }).fill(title);
  await dialog.getByLabel('Ссылка на подарок', { exact: true }).fill('https://example.com/gift');
  await dialog.getByLabel('Примерная цена', { exact: true }).fill(price);
  if (price === '3000')
    await expect(dialog.getByText('Цена выше бюджета игры.', { exact: false })).toBeVisible();
  await dialog.getByRole('button', { name: 'Добавить пожелание', exact: true }).click();
  await expect(dialog).not.toBeVisible();
  await expect(page.getByRole('heading', { name: title, exact: true })).toBeVisible();
}

test('all 25 API operations through the interface, roles, conflicts and lifecycle', async ({
  page,
}) => {
  const creds = credentials();
  const operations = new Set<string>();
  page.on('request', (req) => {
    const url = new URL(req.url());
    if (url.pathname.startsWith('/api/'))
      operations.add(
        req.method() + ' ' + url.pathname.replace(/[0-9a-f]{8}-[0-9a-f-]{27,}/g, ':id'),
      );
  });
  await page.goto('/games');
  await expect(page).toHaveURL(/\/login\?returnUrl=/);
  await page.getByRole('button', { name: 'Войти', exact: true }).click();
  await expect(page.getByText('Заполните поле')).toHaveCount(2);
  await page.getByLabel('Логин', { exact: true }).fill(creds.login);
  await page.getByLabel('Пароль', { exact: true }).fill('wrong');
  await page.getByRole('button', { name: 'Войти', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('Неверный логин или пароль');
  await login(page, creds.login, creds.password);
  await page.goto('/accounts');
  for (const name of ['anya', 'boris', 'vera', 'temporary']) {
    await page.getByRole('button', { name: '+ Создать аккаунт', exact: true }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel('Логин', { exact: true }).fill('e2e_' + name);
    await dialog.getByLabel('Пароль', { exact: true }).fill(creds.userPassword);
    await dialog.getByRole('button', { name: 'Создать аккаунт', exact: true }).click();
    await expect(dialog).not.toBeVisible();
    await expect(page.getByRole('cell', { name: 'e2e_' + name, exact: true })).toBeVisible();
  }
  await page.getByLabel('Поиск', { exact: true }).fill('e2e_anya');
  await expect(page.getByRole('cell', { name: 'e2e_boris', exact: true })).not.toBeVisible();
  await page.getByRole('button', { name: 'Сбросить фильтры', exact: true }).click();
  const tempId = await createGame(page, 'Черновик для удаления');
  await page.getByRole('button', { name: 'Удалить', exact: true }).click();
  await confirmAction(page, 'Удалить');
  await expect(page).toHaveURL(/\/games$/);
  const id = await createGame(page, 'Подарки для друзей');
  await expect(
    page.getByRole('button', { name: 'Провести жеребьёвку', exact: true }),
  ).toBeDisabled();
  await addParticipant(page, creds.login, 'Организатор');
  await addParticipant(page, 'e2e_anya', 'Аня');
  await expect(
    page.getByRole('button', { name: 'Провести жеребьёвку', exact: true }),
  ).toBeDisabled();
  await addParticipant(page, 'e2e_boris', 'Борис');
  await addParticipant(page, 'e2e_vera', 'Вера');
  await addParticipant(page, 'e2e_temporary', 'Временный');
  await page.getByRole('heading', { name: 'Временный', exact: true }).getByRole('link').click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Временный');
  const temporaryParticipant = page.url().split('/').pop()!;
  await addWish(page, 'Пожелание для удаления', '0');
  await page
    .getByRole('heading', { name: 'Пожелание для удаления', exact: true })
    .getByRole('link')
    .click();
  await page.getByRole('button', { name: 'Удалить', exact: true }).click();
  await confirmAction(page, 'Удалить');
  await expect(page).toHaveURL(/\/wishes$/);
  await page.goto('/participants/' + temporaryParticipant);
  await page.getByRole('button', { name: 'Удалить', exact: true }).click();
  await confirmAction(page, 'Удалить');
  await expect(page).toHaveURL(/\/participants$/);
  await page.goto('/games/' + id);
  await page.getByRole('heading', { name: 'Аня', exact: true }).getByRole('link').click();
  await page.getByRole('button', { name: 'Редактировать', exact: true }).click();
  let dialog = page.getByRole('dialog');
  await dialog.getByLabel('Имя участника', { exact: true }).fill('Аня Петрова');
  await dialog.getByRole('button', { name: 'Сохранить изменения', exact: true }).click();
  await expect(dialog).not.toBeVisible();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Аня Петрова');
  await addWish(page, 'Книга о путешествиях', '3000');
  await addWish(page, 'Сюрприз без цены', '');
  await page
    .getByRole('heading', { name: 'Книга о путешествиях', exact: true })
    .getByRole('link')
    .click();
  await page.getByRole('button', { name: 'Редактировать', exact: true }).click();
  dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('combobox', { name: 'Участник', exact: true })).toBeDisabled();
  await dialog.getByLabel('Название пожелания', { exact: true }).fill('Книга и открытка');
  await dialog.getByRole('button', { name: 'Сохранить изменения', exact: true }).click();
  await expect(dialog).not.toBeVisible();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Книга и открытка');
  // An independent writer changes the version after the editor has loaded it.
  await page.goto('/games/' + id + '/edit');
  await expect(page.getByLabel('Название игры', { exact: true })).toHaveValue('Подарки для друзей');
  const token = await page.evaluate(
    () => JSON.parse(sessionStorage.getItem('secret-santa-session')!).accessToken,
  );
  const current = await (
    await page.request.get('/api/games/' + id, { headers: { Authorization: 'Bearer ' + token } })
  ).json();
  const changed = await page.request.put('/api/games/' + id, {
    headers: { Authorization: 'Bearer ' + token },
    data: {
      title: current.title,
      description: 'Изменено в другом окне',
      budget: current.budget,
      exchangeDate: current.exchangeDate,
      version: current.version,
    },
  });
  expect(changed.ok()).toBe(true);
  await page.getByLabel('Название игры', { exact: true }).fill('Мой несохранённый ввод');
  await page.getByRole('button', { name: 'Сохранить изменения', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('Версия игры изменилась');
  await expect(page.getByLabel('Название игры', { exact: true })).toHaveValue(
    'Мой несохранённый ввод',
  );
  await page.getByRole('button', { name: 'Загрузить актуальные данные', exact: true }).click();
  await confirmAction(page, 'Загрузить');
  await expect(page.getByLabel('Описание', { exact: true })).toHaveValue('Изменено в другом окне');
  await page.getByLabel('Название игры', { exact: true }).fill('Подарки для друзей');
  await page.getByRole('button', { name: 'Сохранить изменения', exact: true }).click();
  await expect(page).toHaveURL(new RegExp('/games/' + id + '$'));
  for (const [kind, sorts] of Object.entries({
    games: ['-title', 'title', 'budget', '-budget', 'exchangeDate', '-exchangeDate'],
    participants: ['-displayName', 'displayName'],
    wishes: ['-title', 'title', 'estimatedPrice', '-estimatedPrice'],
  })) {
    await page.goto('/' + kind + '?view=table');
    await expect(page.locator('table')).toBeVisible();
    for (const sort of sorts) {
      const label = (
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
      )[sort];
      await choose(page, page, 'Сортировка', label);
      await expect(page).toHaveURL(new RegExp('sort=' + encodeURIComponent(sort)));
    }
    await page
      .getByLabel('Поиск', { exact: true })
      .fill(kind === 'games' ? 'Подарки' : kind === 'participants' ? 'Аня' : 'Книга');
    await expect(page).toHaveURL(/search=/);
    await expect(page.locator('table')).toBeVisible();
    await page.locator('mat-button-toggle[value="cards"] button').click();
    await expect(page).toHaveURL(/view=cards/);
    await expect(page.getByLabel('Поиск', { exact: true })).not.toHaveValue('');
  }
  await page.goto('/wishes');
  await choose(page, page, 'Игра', 'Подарки для друзей');
  await choose(page, page, 'Участник', 'Аня Петрова');
  await expect(page).toHaveURL(/participantId=/);
  await page.reload();
  await expect(page.getByRole('combobox', { name: 'Участник', exact: true })).toContainText(
    'Аня Петрова',
  );
  await page.goto('/reports?gameId=' + id);
  await expect(
    page.getByRole('heading', { name: 'Можно проводить жеребьёвку', exact: true }),
  ).toBeVisible();
  await expect(page.getByText('Сюрприз без цены', { exact: true })).toHaveCount(0);
  await expect(page.getByText('Без указанной цены', { exact: true })).toBeVisible();
  await page.goto('/games/' + id);
  await page.getByRole('button', { name: 'Провести жеребьёвку', exact: true }).click();
  await confirmAction(page, 'Провести жеребьёвку');
  await expect(page.locator('app-status')).toContainText('Жеребьёвка проведена');
  await expect(page.getByRole('button', { name: '+ Добавить участника', exact: true })).toHaveCount(
    0,
  );
  await page.getByRole('link', { name: 'Мой получатель ↗', exact: true }).click();
  await expect(page.locator('.recipient-reveal')).toBeVisible();
  await page.goto('/games/' + id);
  await page.getByRole('button', { name: 'Завершить игру', exact: true }).click();
  await confirmAction(page, 'Завершить');
  await expect(page.locator('app-status')).toContainText('Завершена');
  await page.getByRole('button', { name: 'Меню аккаунта', exact: true }).click();
  await page.getByRole('menuitem', { name: 'Выйти из аккаунта', exact: true }).click();
  await expect(page).toHaveURL(/\/login$/);
  await login(page, 'e2e_anya', creds.userPassword);
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Игры.', exact: true })).toBeVisible();
  await expect(page.getByRole('link', { name: /Аккаунты/ })).toHaveCount(0);
  await expect(page.getByRole('link', { name: '+ Создать игру', exact: true })).toHaveCount(0);
  await page.goto('/participants');
  await expect(page.locator('.record-card')).toHaveCount(2);
  await expect(page.getByRole('button', { name: /Изменить|Удалить/ })).toHaveCount(0);
  await page.goto('/games/' + id + '/recipient');
  await expect(page.locator('.recipient-reveal')).toBeVisible();
  await page.goto('/reports?gameId=' + id);
  await expect(
    page.getByRole('heading', { name: 'Кто ещё не добавил пожелания', exact: true }),
  ).toHaveCount(0);
  for (const path of ['/accounts', '/games/new', '/games/' + id + '/edit']) {
    await page.goto(path);
    await expect(
      page.getByRole('heading', { name: 'Недостаточно прав', exact: true }),
    ).toBeVisible();
  }
  for (const operation of [
    'POST /api/auth/login',
    'GET /api/me',
    'GET /api/accounts',
    'POST /api/accounts',
    'GET /api/games',
    'GET /api/games/:id',
    'POST /api/games',
    'PUT /api/games/:id',
    'DELETE /api/games/:id',
    'POST /api/games/:id/draw',
    'POST /api/games/:id/complete',
    'GET /api/participants',
    'GET /api/participants/:id',
    'POST /api/participants',
    'PUT /api/participants/:id',
    'DELETE /api/participants/:id',
    'GET /api/wishes',
    'GET /api/wishes/:id',
    'POST /api/wishes',
    'PUT /api/wishes/:id',
    'DELETE /api/wishes/:id',
    'GET /api/me/games/:id/recipient',
    'GET /api/reports/games',
    'GET /api/reports/games/:id/readiness',
    'GET /api/reports/games/:id/budget',
  ])
    expect(operations, operation).toContain(operation);
  expect(tempId).not.toBe(id);
});

test('360px layout, direct URLs, unknown routes, empty and network states', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto('/login');
  await expect(page.getByLabel('Логин', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Войти', exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
  const c = credentials();
  await login(page, c.login, c.password);
  await expect(page.getByRole('button', { name: 'Открыть меню', exact: true })).toBeVisible();
  await page.screenshot({ path: 'test-results/mobile-games.png', fullPage: true });
  await page.locator('mat-button-toggle[value="table"] button').click();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
  await page.getByLabel('Поиск', { exact: true }).fill('Нет такой игры 987654');
  await expect(page.getByRole('heading', { name: 'Ничего не найдено', exact: true })).toBeVisible();
  await page.goto('/does-not-exist');
  await expect(
    page.getByRole('heading', { name: 'Такой страницы нет', exact: true }),
  ).toBeVisible();
  await page.route('**/api/games', (route) => route.fulfill({ status: 503, body: 'unavailable' }));
  await page.goto('/games');
  await expect(page.getByRole('alert')).toContainText('Ошибка сервера');
  await page.unroute('**/api/games');
  await page.getByRole('button', { name: 'Повторить запрос', exact: true }).click();
  await expect(page.locator('.record-card').first()).toBeVisible();
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.screenshot({ path: 'test-results/desktop-games.png', fullPage: true });
});
