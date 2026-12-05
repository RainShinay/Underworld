# Выпуск Underworld

Короткий чек-лист перед публикацией. Пока не выполнены пункты 1–3, сайт
должен оставаться в состоянии «сборка готовится», а установщик нельзя
называть рабочим платным релизом.

## 0. Юридический стоп-кран

- Заполнить оператора в `site/privacy.html` и `site/terms.html` (ИП/НПД,
  ИНН, адрес, контакт). Без этого не принимать реальные платежи и PII.
- Хостинг API/БД — в России. Зарубежный serverless допустим только для
  статического теста без PII.
- Не включать оплату до эквайринга, оферты и порядка возврата.

## 1. API

```bash
cp deploy/.env.example deploy/.env
# заполнить SITE_ORIGIN, ADMIN_TOKEN, LICENSE_KEY_PEPPER,
# LICENSE_PRIVATE_KEY_PATH; БД — на постоянном диске
docker compose up -d --build
curl -fsS https://<домен>/api/health
```

### Вход по коду из письма

`PUBLIC_SITE_URL` должен указывать на публичный HTTPS-сайт: из него строятся
ссылки подтверждения устройства. Для писем задайте `RESEND_API_KEY`,
`EMAIL_FROM` (домен подтверждён в Resend) и отдельный `EMAIL_CODE_PEPPER`.
`AUTH_DEV_CODES=1` — только локально: в продакшене API не должен возвращать
код в ответе. Без Resend endpoint отвечает `503 EMAIL_NOT_CONFIGURED`, а вход
по паролю продолжает работать.

`LICENSE_KEY_PEPPER` после первой выдачи не менять. Приватный ключ
Ed25519 не коммитить. Без него активация вернёт `503 LICENSE_KEY_MISSING`,
хотя записи ключей выпускать можно — продавать в таком состоянии нельзя.

## 2. Тестовый ключ

1. Открыть `https://<домен>/admin`, войти по `ADMIN_TOKEN`.
2. Выпустить `pro-30-1` на тестовый e-mail, скопировать ключ один раз.
3. Убедиться, что в списке он `active`, слоты `0/1`.
4. Не пересылать ключ в открытые каналы и не хранить его в репозитории.

## 3. Сборка

```bash
export UNDERWORLD_API_URL=https://<домен>   # голый HTTPS-origin
pnpm typecheck
pnpm test:license
pnpm test:server
pnpm build:win
node scripts/sha256sums.mjs
```

Адрес зашивается в `out/main/index.js`; после сборки проверить:

```bash
grep -F "https://<домен>" out/main/index.js
```

Если адреса нет — установщик не активирует ручные ключи без ручного
ввода endpoint. GitHub Actions дополнительно требует repository variable
`UNDERWORLD_API_URL` и падает без неё.

## 3a. Android

```powershell
$env:JAVA_HOME = "D:\uw-android-toolchain\jdk"
$env:GRADLE_USER_HOME = "D:\uw-android-toolchain\gradle-home"
.\android\gradlew.bat -p android :app:assembleDebug `
  -Punderworld.apiUrl=https://<домен> `
  -Punderworld.siteUrl=https://<домен>
```

- Debug package — `app.underworld.mobile.debug`, разрешает cleartext для
  локального API. Release package — `app.underworld.mobile`, HTTPS-only.
- `SITE_URL` используется для ссылки на кабинет и политику; `API_URL` — для
  запросов. Если `SITE_URL` не задан, он равен `API_URL`.
- Release подписывается вручную (`zipalign` + `apksigner`, схемы v2+v3): keystore
  лежит вне репозитория, в git его нет. В `android/README.md` — команды подписи и
  проверки. `app-release-unsigned.apk` — промежуточный файл, не распространять.
- На телефоне проверить: consent, вход через браузер, trial, каталог игр,
  WARP, выход. Без телефона сборка считается только скомпилированной.

## 4. Чистая Windows VM

- Установить `.exe` из `dist/`, проверить запрос прав администратора.
- Активировать тестовый `UW-…`: должен появиться PRO, срок и `1/1`.
- Перезапустить приложение: PRO сохраняется, ключ каталога не запрашивается.
- Нажать «Деактивировать»: FREE, в админке слот `0/1`.
- Проверить обновление поверх установленной версии и удаление.
- Подпись пока отсутствует; SmartScreen будет предупреждать. Это известное
  ограничение, а не повод отключать проверки.

## 5. Публикация

1. Загрузить `.exe` и `.7z` в GitHub Releases или на CDN.
2. Заполнить `site/config.js`: `downloadUrl`, `portableUrl`, `sha256`,
   `apiUrl` (публичный HTTPS API); при необходимости `githubUrl`,
 `telegramUrl`, `mail`.
3. Обновить `version`/`size` и проверить, что кнопки больше не показывают
   «скоро».
4. Скопировать `SHA256SUMS.txt` рядом с файлами.
5. Пройти сайт на 390 px и 1440 px, проверить `privacy.html`/`terms.html`.

## 6. После запуска

- Выдавать ключи только после подтверждённой оплаты; хранить заказ и
  e-mail отдельно от анонимной телеметрии.
- Отзыв ключа закрывает новые активации, но не отключает уже выданный
  офлайн-срок. Не обещать мгновенный бан. 
- При утечке ключа — `revoke`; при потере устройства — `reset` слотов.
- E-mail-доставка, аккаунты и платежи — отдельные этапы, не выдавать их за
  готовые.