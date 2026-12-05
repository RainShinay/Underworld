# Underworld — деплой и запуск

Документ для владельца проекта. Секреты сюда не записываются: только имена
переменных и порядок действий.

## Что уже опубликовано

| Что | Адрес | Состояние |
|---|---|---|
| Сайт | <https://underworld-nu.vercel.app/> | production, Vercel; версия 1.3.4, блок «Обновления» |
| API | <https://underworld-api.vercel.app> | production, Vercel; версия 1.1.0, probe в каталоге |
| Облачная диагностика (API) | <https://underworld-api.vercel.app/api/account/diagnostics> | production; без входа `401`, Pro + явное согласие, только метаданные; сравнение проверок — на клиенте |
| Облачные копии профилей (API) | <https://underworld-api.vercel.app/api/account/profile-backups> | production с 2026-12-05; без входа `401`, Pro-аккаунт, только шифртекст, до 5 копий по 768 КиБ, 90 дней |
| Поддержка | <https://underworld-nu.vercel.app/support> | production, Vercel; контакты из `config.js`, пока бот не запущен |
| Проверка API | <https://underworld-api.vercel.app/api/health> и `/healthz` | `200 {"ok":true,"version":"1.1.0"}` |
| Установщик | [Underworld_x64.exe](https://github.com/RainShinay/Underworld-Releases/releases/download/v1.3.4/Underworld_x64.exe) | 87 359 512 Б, SHA-256 `2fd970f9…a44372` |
| Portable | [Underworld_x64-portable.7z](https://github.com/RainShinay/Underworld-Releases/releases/download/v1.3.4/Underworld_x64-portable.7z) | 79 504 227 Б, SHA-256 `2eebd03c…84ec39` |
| Android | [Underworld-Android-0.1.2.apk](https://github.com/RainShinay/Underworld-Releases/releases/download/v1.3.4/Underworld-Android-0.1.2.apk) | 15 827 053 Б, SHA-256 `c42a2af0…6b692e`, v2+v3 |
| Бинарники | <https://github.com/RainShinay/Underworld-Releases> | единственный публичный репозиторий |
| Исходники | приватные `Underworld`, `Underworld-site`, `Underworld-TG` | публично не видны |

Источники и релизы совпадают: клиент 1.3.4, Android 0.1.2, сайт 1.3.4, API 1.1.0.
Сайт и API передеплоены через Vercel CLI 2026-12-05 и проверены запросами:
`/api/health` и `/healthz` — `200` с версией 1.1.0, каталог отдаёт 42 игры с
`probe`, `/api/license/products` — `200`, `/admin` — `200`. Ссылки, размеры и
SHA-256 обновляются только после фактической загрузки файлов и проверки хешей;
нельзя обещать несуществующий установщик. Реальная Pro-загрузка диагностики под
живым аккаунтом на production всё ещё не выполнялась.

Проверка контрольной суммы после скачивания:

```powershell
Get-FileHash .\Underworld_x64.exe -Algorithm SHA256
```

SHA-256 на сайте должен совпасть с выводом. Если не совпал — не запускайте файл.

## Что нужно сделать владельцу

Секреты: `ADMIN_TOKEN` прокручен 2026-12-05 — новый лежит в Vercel
(`underworld-api`) и в локальном `D:\Underworld-TG\.env`; старый больше не
принимается (`/api/admin/stats` с ним — `401`). Токен бота всё ещё нужно
перевыпустить в BotFather: после этого обновить `.env` и Render. Не вставляйте
токены в чат, коммиты и скриншоты.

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
4. Проверить будущий пост без отправки. Пример ниже — для опубликованного 1.3.4:

```bash
npm run announce -- --version 1.3.4 --notes "Избранные игры без Pro и Android 0.1.2" \
  --download https://github.com/RainShinay/Underworld-Releases/releases/download/v1.3.4/Underworld_x64.exe \
  --site https://underworld-nu.vercel.app --sha256 2fd970f9cfbfe4bc5813ace060155df252a72583d04d621b8b2ccde5d7a44372 --dry-run
```

5. Убрать `--dry-run` только после проверки текста.

### 3. Публичный сайт

- Правки: `D:\Underworld-site`, ветка `dev`; проверка `npm test`.
- Деплой: из папки сайта `vercel --prod --yes` (CLI уже авторизован, проект
  `underworld` привязан). Git-интеграция в панели пока не переключена на этот
  репозиторий, поэтому пуш сам не деплоит — после правок нужен CLI или
  переподключение в Vercel → Settings → Git.
  `vercel git connect` из CLI возвращает «Failed to connect»: у аккаунта Vercel
  не установлено GitHub-приложение для этого репозитория — установка только в
  панели (Settings → Git).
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

Android-клиент собран и опубликован: `app.underworld.mobile` 0.1.2 (versionCode 3),
подпись v2+v3, файл `Underworld-Android-0.1.2.apk` в релизе `v1.3.4`; APK 0.1.1
остаётся там же для отката. В 0.1.2 добавлена смена пароля из приложения. Keystore лежит
вне репозитория — без него обновления поверх установленной версии не встанут.
WARP и Shizuku по-прежнему требуют проверки на реальном устройстве: adb его
в этом окружении не видит, поэтому сборка считается только скомпилированной.
