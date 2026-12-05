# Underworld — деплой и запуск

Документ для владельца проекта. Секреты сюда не записываются: только имена
переменных и порядок действий.

## Что уже опубликовано

| Что | Адрес | Состояние |
|---|---|---|
| Сайт | <https://underworld-nu.vercel.app/> | production, Vercel |
| API | <https://underworld-api.vercel.app> | production, Vercel |
| Облачная диагностика (API) | <https://underworld-api.vercel.app/api/account/diagnostics> | production; без входа `401`, Pro + явное согласие, только метаданные; сравнение проверок — на клиенте |
| Облачные копии профилей (API) | <https://underworld-api.vercel.app/api/account/profile-backups> | production с 2026-12-05; без входа `401`, Pro-аккаунт, только шифртекст, до 5 копий по 768 КиБ, 90 дней |
| Поддержка | <https://underworld-nu.vercel.app/support> | production, Vercel; контакты из `config.js`, пока бот не запущен |
| Проверка API | <https://underworld-api.vercel.app/api/health> | `200 {"ok":true}` |
| Установщик | [Underworld_x64.exe](https://github.com/RainShinay/Underworld-Releases/releases/download/v1.1.0/Underworld_x64.exe) | 87 361 729 Б, SHA-256 `fd558a21…cb9ed` |
| Portable | [Underworld_x64-portable.7z](https://github.com/RainShinay/Underworld-Releases/releases/download/v1.1.0/Underworld_x64-portable.7z) | 79 506 359 Б, SHA-256 `f22f4757…1b9` |
| Бинарники | <https://github.com/RainShinay/Underworld-Releases> | единственный публичный репозиторий |
| Исходники | приватные `Underworld`, `Underworld-site`, `Underworld-TG` | публично не видны |

В исходниках сейчас 1.2.0, но в таблице выше — **последний опубликованный и
проверенный** выпуск 1.1.0. Ссылки, размеры и SHA-256 на 1.2.0 меняются только
после фактической загрузки обоих файлов и проверки хешей; нельзя обещать
несуществующий установщик. Серверный API с облачной историей и облачными
копиями профилей задеплоен и проверен 2026-12-05: health — `200`, GET/DELETE
`/api/account/profile-backups` без входа — `401`, миграция `profile_backups`
выполняется при старте. В опубликованном клиенте 1.1.0 этих карточек нет — они
в локальной сборке 1.2.0. Реальная Pro-загрузка на production не выполнялась.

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
4. Проверить будущий пост без отправки. Пример ниже — для уже опубликованного
   1.1.0; для 1.2.0 подставить новые URL и фактический SHA-256:

```bash
npm run announce -- --version 1.1.0 --notes "Коротко: что изменилось" \
  --download https://github.com/RainShinay/Underworld-Releases/releases/download/v1.1.0/Underworld_x64.exe \
  --site https://underworld-nu.vercel.app --sha256 fd558a21f3e33170dadd34a968d4d2fef561305e7f28401ab166080a779cb9ed --dry-run
```

5. Убрать `--dry-run` только после проверки текста.

### 3. Публичный сайт

- Правки: `D:\Underworld-site`, ветка `dev`; проверка `npm test` и `node --check account.js buy.js app.js`,
  затем деплой Vercel.
- `apiUrl` и `telegramBot`/support-ссылки меняются в `config.js`, код не
  трогается. Пустые значения выключают кнопки, а не показывают фальшивый успех.
- После смены версии и **фактической загрузки** обновить `config.js`,
  `sitemap.xml`, README/DEPLOY и release notes, затем пересчитать SHA-256.
- `/support` — публичная страница поддержки (`support.html`, `support.js`).
  `telegramBot`, `telegramSupport`, `telegramChannel` и `mail` берутся из
  `config.js`; пустые/невалидные значения отключают кнопку или скрывают канал.
  После запуска бота указать его username без `@`, передеплоить и проверить
  ссылки «Бот поддержки», «Канал обновлений» и `mailto:.

### 4. Релиз Windows

```powershell
cd D:\Underworld
$env:USERPROFILE='C:\Users\Pusha'; $env:HOMEDRIVE='C:'; $env:HOMEPATH='\Users\Pusha'
pnpm test
pnpm typecheck
pnpm build:win
```

Артефакты — в `dist-release`. До публикации проверить:
- `pnpm test` и оба typecheck зелёные, `profile-backup.test.mjs` — 11/11,
  `config-import.test.mjs` — 11/11, `cloud-diagnostics.test.mjs` — 11/11,
  `cloud-profile-backup.test.mjs` — 7/7, API — 133 проверки;
- `config:export` не содержит `license`, `licenseDeviceId`, `tgws.secret`,
  `warp.key`; импорт показывает предпросмотр, сохраняет лицензию, создаёт
  снимок `before-import` и применяется только по одноразовому токену;
- шифрованный бэкап профилей восстанавливается под паролем на чистом профиле;
- облачная копия загружается только после согласия, содержит только конверт,
  не принимает пароль/открытые данные, не превышает 5 копий и 90 дней;
- сравнение облачных проверок строится на метаданных, не отправляет полный
  отчёт и корректно отклоняет одинаковые/битые прогоны;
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

Android-клиент собран и опубликован: `app.underworld.mobile` 0.1.1, подпись
v2+v3, файл `Underworld-Android-0.1.1.apk` в релизе `v1.3.4`. Keystore лежит
вне репозитория — без него обновления поверх установленной версии не встанут.
WARP и Shizuku по-прежнему требуют проверки на реальном устройстве: adb его
в этом окружении не видит, поэтому сборка считается только скомпилированной.
