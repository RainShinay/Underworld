---
tags: [underworld, architecture]
---

# Архитектура

## Слои

~~~text
React renderer (pages, stores, i18n)
        │  window.api (типизированный preload)
        ▼
Electron main (ipcMain handlers)
        ├── config.yaml ............ настройки, лицензия, cloudApiUrl
        ├── safeStorage ............ cloud-session.bin (токен сессии)
        ├── core/license.ts ........ офлайн Ed25519
        ├── core/cloud.ts .......... HTTPS-клиент аккаунтов
        ├── core/telemetry.ts ...... очередь и consent
        ├── core/warp.ts ........... WARP/SOCKS5
        └── core/tgws/zapret/hosts . сервисы и апдейтеры

HTTP(S) ──► Underworld API (Node 24, node:sqlite)
             ├── /api/auth/*      аккаунты и сессии
             ├── /api/telemetry   анонимные события
             └── /api/admin/*     статистика, лицензии, retention
~~~

## Electron

- Точка входа: `src/main/index.ts`, окно и single-instance lock.
- IPC зарегистрирован в `src/main/utils/ipc.ts`; каждый ответ оборачивается в `{ok, value, message}`, renderer разворачивает через `invoke<T>()`.
- Типы общих данных: `src/shared/types/app.d.ts`. `AppConfig` — единственный контракт конфига.
- `CONFIG_VERSION = 2` в `src/main/utils/template.ts`; новые поля добавляются с дефолтами, миграция не ломает старый YAML.
- Renderer не имеет Node-доступа; всё, что требует ФС/сеть/ОС, идёт через IPC.

## Конфиг

Путь: `%APPDATA%/underworld-dev/config.yaml` (dev) или `underworld/config.yaml` (prod).

Ключевые группы:

- `appearance`: `motionLevel`, `motionOverride` (ручное согласие обойти системный reduced), `neonStyle` (`off|line|duo|pulse`), `opaqueButtons`, `backgroundAnimated`.
- `sidebarAutoHide`.
- `license`: `key`, `plan`, `email`, `validUntil`, `features`, `activatedAt`.
- `cloudApiUrl`, `telemetryEnabled`, `telemetryConsentVersion`, `telemetryInstallId`.
- `warp`: `endpoint`, `mode`, `country`.

Секреты в YAML не хранятся. Токен аккаунта — отдельный бинарный файл, зашифрованный ОС.

## Потоки

### Запуск

1. Загружается конфиг, применяется тема/неон.
2. `initTelemetry()` ставит 30-секундный таймер, но ничего не отправляет без согласия.
3. Renderer запрашивает `cloudStatus()` и `telemetryStatus()`.
4. `App.tsx` на каждый `pathname` отправляет `page.view` — main решает, включена ли телеметрия.

### Вход в аккаунт

1. Renderer вызывает `cloudLogin(email, password)`.
2. Main делает `POST /api/auth/login` с таймаутом 12 с.
3. Токен шифруется `safeStorage` и пишется в `cloud-session.bin`; renderer получает только публичный профиль.
4. `cloudStatus()` кэширует профиль на 60 с; при 401 токен стирается.

### Отправка статистики

1. `track(name, props)` фильтрует allowlist и запрещённые ключи.
2. Событие попадает в память (максимум 100).
3. Flush каждые 30 с или при 10 событиях; батч до 20.
4. `POST /api/telemetry`; сервер проверяет версию согласия и PII-ключи.
5. При ошибке события остаются в очереди; UI показывает «в очереди», а не «отправлено».

## Сервер

`server/src/server.mjs` — HTTP API; хранилище выбирается в `server/src/storage.mjs`: SQLite (`node:sqlite`, по умолчанию) или Supabase Postgres (`pg`). WAL/foreign keys — для SQLite, таймауты, scrypt, SHA-256 сессий. Схема создаётся идемпотентно; статика сайта не входит в API.

## Границы доверия

- Renderer считается менее доверенным: Pro-проверки, лицензия и сеть — в main.
- API не доверяет клиенту: проверяет consent version, размеры полей, PII, rate limit.
- Приватный ключ лицензий — только на машине владельца/сервере выдачи, не в клиенте.
- TLS обязателен, кроме localhost.

## Связанное

- [[03 Pro and Licensing]]
- [[04 Accounts and Telemetry]]
- [[05 Deployment]]
