import { bootstrapApplication } from '@angular/platform-browser';
import { appConfig } from './app/app.config';
import { App } from './app/app';
import { API_URL, normalizeApiUrl, RuntimeConfig } from './app/core/api';
async function start() {
  const response = await fetch('/app-config.json', { cache: 'no-store' });
  if (!response.ok) throw new Error('Не удалось загрузить конфигурацию приложения');
  const config: RuntimeConfig = await response.json();
  if (typeof config.apiUrl !== 'string') throw new Error('В конфигурации не указан apiUrl');
  await bootstrapApplication(App, {
    providers: [
      ...appConfig.providers,
      { provide: API_URL, useValue: normalizeApiUrl(config.apiUrl) },
    ],
  });
}
start().catch((error) => {
  console.error(error);
  const root = document.querySelector('app-root');
  if (root)
    root.textContent =
      'Не удалось запустить приложение. Проверьте app-config.json и обновите страницу.';
});
