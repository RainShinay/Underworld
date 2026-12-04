# Underworld — деплой и запуск

Документ для владельца проекта. Секреты сюда не записываются: только имена
переменных и порядок действий.

## Что уже опубликовано

| Что | Адрес | Состояние |
|---|---|---|
| Сайт | <https://underworld-nu.vercel.app/> | production, Vercel |
| API | <https://underworld-api.vercel.app> | production, Vercel |
| Поддержка | <https://underworld-nu.vercel.app/support> | production, Vercel; контакты из `config.js`, пока бот не запущен |
| Проверка API | <https://underworld-api.vercel.app/api/health> | `200 {"ok":true}` |
| Установщик | [Underworld_x64.exe](https://github.com/RainShinay/Underworld-Releases/releases/download/v1.0.1/Underworld_x64.exe) | 87 358 062 Б, SHA-256 `5cf147e3…fa653` |
| Portable | [Underworld_x64-portable.7z](https://github.com/RainShinay/Underworld-Releases/releases/download/v1.0.1/Underworld_x64-portable.7z) | 79 502 969 Б, SHA-256 `5f25f1d8…32eaa` |
| Бинарники | <https://github.com/RainShinay/Underworld-Releases> | единственный публичный репозиторий |
| Исходники | приватные `Underworld`, `Underworld-site`, `Underworld-TG` | публично не видны |

Проверка контрольной суммы после скачивания:

```powershell
Get-FileHash .\Underworld_x64.exe -Algorithm SHA256
```

SHA-256 на сайте должен совпасть с выводом. Если не совпал — не запускайте файл.

## Что нужно сделать владельцу

### 1. Бот продаж и поддержки

1. В [@BotFather](https://t.me/BotFather) создать бота или взять существующего.
2. В `D:\Underworld-TG` скопировать `.env.example` в `.env` и заполнить:
   - `TELEGRAM_BOT_TOKEN` — токен BotFather;
   - `UNDERWORLD_API_URL=https://underworld-api.vercel.app`;
   - `UNDERWORLD_ADMIN_TOKEN` — тот же admin-секрет, что в API;
   - `UNDERWORLD_ADMIN_CHAT_ID` — ваш личный chat id (или ID группы);
   - `UNDERWORLD_ADMIN_USER_IDS` — ваш numeric user id;
   - `PAYMENT_MODE`, `STARS_PER_RUB` — по выбранной схеме.
3. Запустить `npm start`. Бот работает long polling, поэтому нужен постоянно
   работающий процесс (VPS/домашний ПК), не Vercel-функция.
4. Проверить в Telegram: `/start`, `/support`, ответ на обращение, `/buy`,
   `/orders`, `/admin`, `/ping`.
5. После проверки указать `telegramBot` в `D:\Underworld-site\config.js`
   (без `@`). Сайт начнёт вести покупку в бота.

### 2. Канал обновлений

1. Создать публичный канал, добавить бота администратором с правом публикации.
2. В `D:\Underworld-TG\.env`:
   `UNDERWORLD_UPDATES_CHANNEL_URL=https://t.me/<канал>`;
   `TELEGRAM_UPDATES_CHANNEL=@<канал>`;
   `UNDERWORLD_SITE_URL=https://underworld-nu.vercel.app`.
3. Перезапустить бота — появится кнопка «Обновления Underworld» и `/updates`.
4. Проверить будущий пост без отправки:

```bash
npm run announce -- --version 1.0.1 --notes "Коротко: что изменилось" \
  --download https://github.com/RainShinay/Underworld-Releases/releases/download/v1.0.1/Underworld_x64.exe \
  --site https://underworld-nu.vercel.app --sha256 5cf147e3de006ccdb510e7b652b8c072a939ab883b7eb126b0b931c2157fa653 --dry-run
```

5. Убрать `--dry-run` только после проверки текста.

### 3. Публичный сайт

- Правки: `D:\Underworld-site`, ветка `dev`; проверка `npm test` и `node --check account.js buy.js app.js`,
  затем деплой Vercel.
- `apiUrl` и `telegramBot`/support-ссылки меняются в `config.js`, код не
  трогается. Пустые значения выключают кнопки, а не показывают фальшивый успех.
- После смены версии обновить `config.js`, `sitemap.xml` и release notes,
  затем пересчитать SHA-256.
- `/support` — публичная страница поддержки (`support.html`, `support.js`).
  `telegramBot`, `telegramSupport`, `telegramChannel` и `mail` берутся из
  `config.js`; пустые/невалидные значения отключают кнопку или скрывают канал.
  После запуска бота указать его username без `@`, передеплоить и проверить
  ссылки «Бот поддержки», «Канал обновлений» и `mailto:.

### 4. Релиз Windows

```powershell
cd D:\Underworld
$env:USERPROFILE='C:\Users\Pusha'; $env:HOMEDRIVE='C:'; $env:HOMEPATH='\Users\Pusha'
pnpm typecheck
pnpm build:win
```

Артефакты — в `dist-release`. Проверить:
- `latest.yml` содержит новую версию и имя файла;
- встроенный `app-update.yml` смотрит на `RainShinay/Underworld-Releases`;
- SHA-256 в release notes и на сайте совпадает с фактическим файлом;
- установщик запускается на чистой Windows 10/11 (UAC ожидаем: манифест
  требует администратора).

### 5. Ветки и приватность

- `dev` — разработка; `master` — стабильная точка после проверок.
- Исходники не публикуются. Публичный только бинарный репозиторий.
- Токены, `.env`, `data/`, keystore и пароли не коммитятся.
- Перед публикацией: `git status`, `git diff`, поиск секретов, тесты.

## Код-подпись

Сейчас установщик **не подписан**. Windows SmartScreen покажет предупреждение.
Для нормального запуска нужен сертификат Authenticode (EV или OV) и секреты
подписи в CI; в репозитории сертификата нет. Без него не обещайте «тихую»
установку.

## Android

Android-клиент отложен до отдельной сессии. Текущий APK — тестовый baseline,
release не подписан; не публиковать как стабильный. WARP/Shizuku требуют
проверки на реальном устройстве `RZCTA1X0YFF` (сейчас adb его не видел).
