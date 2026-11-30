---
tags: [underworld, accounts, privacy, telemetry]
---

# Аккаунты и анонимная статистика

## Принципы

- Аккаунт опционален; приложение полноценно без него.
- Статистика opt-in, версионированная (`2026-11-29`), без PII.
- Нет e-mail/IP/ключей/конфигов/hosts/трафика в событиях.
- IP используется только в памяти для rate limit и не пишется в БД.
- Токен сессии не видит renderer.

## API

| Метод | Путь | Назначение |
|---|---|---|
| GET | `/api/health` | liveness, версия, uptime |
| POST | `/api/auth/register` | e-mail, пароль 10–200, имя, `acceptTerms` |
| POST | `/api/auth/login` | сессия на 30 дней |
| GET | `/api/auth/me` | профиль по Bearer |
| POST | `/api/auth/logout` | удалить текущую сессию |
| PATCH | `/api/auth/profile` | имя |
| POST | `/api/auth/password` | смена пароля, другие сессии удаляются |
| GET | `/api/auth/sessions` | активные сессии; `id` — SHA-256 токена |
| DELETE | `/api/auth/sessions` | завершить все сессии, кроме текущей |
| DELETE | `/api/auth/sessions/:hash` | завершить выбранную сессию |
| DELETE | `/api/auth/account` | удалить аккаунт с подтверждением пароля |
| POST | `/api/telemetry` | батч 1–20 событий |
| GET | `/api/telemetry/consent` | публичное описание полей |
| GET | `/api/admin/stats` | сводка (admin) |
| POST | `/api/admin/licenses` | выдача Pro-ключа (admin) |
| POST | `/api/admin/retention` | удалить старые события (admin) |

## Модель данных

~~~sql
accounts(id, email unique nocase, name, password_hash, password_salt,
         plan, plan_expires_at, terms_version, consent_version, consent_at, created_at)
sessions(token_hash pk, account_id fk cascade, created_at, expires_at, last_seen_at)
telemetry_events(id, install_id, event, app_version, os, arch, locale,
                 props json, consent_version, created_at)
~~~

Пароли: scrypt (N=16384 по умолчанию Node) + 16-байтовая соль, сравнение `timingSafeEqual`. Сессии: 32 случайных байта base64url, в БД только SHA-256. Список сессий отдаёт hash как `id`: по нему нельзя войти, но можно отозвать сессию; сам токен остаётся только в main.

## Согласие

`TELEMETRY_CONSENT_VERSION = '2026-11-29'` в main и сервере. Если версия не совпадает, сервер отклоняет батч (`CONSENT_VERSION`), а UI просит согласие заново.

Разрешённые события: `app.start`, `page.view`, `feature.use`, `error`, `telemetry.consent`. Поля: версия, ОС, архитектура, локаль, экран, код ошибки. `props` фильтруются по запрещённым ключам (email, token, key, path, host, ip, name...).

Очередь: до 100 событий, flush 30 с или при 10, батч до 20. При выключении тумблера очередь очищается, новые события не создаются.

## Приватность и удаление

- ID установки — случайные 32 hex, генерируется локально; не является железным ID.
- Сырые события — 90 дней, затем удаление при старте и по admin retention.
- Данные аккаунта удаляются каскадно вместе с сессиями.
- Запрос на удаление статистики: по ID установки через `privacy@underworld.app` (ручной процесс; автоматического endpoint пока нет).
- Политика: `site/privacy.html` (раздел 3 — данные аккаунта), условия: `site/terms.html`.

## Endpoint

`cloudApiUrl` в конфиге или `UNDERWORLD_API_URL`. Валидация: HTTPS, кроме localhost/127.0.0.1/::1; без credentials/path/query/hash. Таймаут 12 с. Ошибки: `CLOUD_NOT_CONFIGURED`, `CLOUD_BAD_ENDPOINT`, `CLOUD_HTTPS_REQUIRED`, `CLOUD_NETWORK`, `CLOUD_TIMEOUT`.

## Известные ограничения

- Нет подтверждения e-mail и восстановления пароля.
- Нет 2FA; список сессий есть, но без названия ОС и геолокации.
- Нет веб-кабинета и админ-UI (только API).
- Нет автоматического удаления статистики по запросу.
- Один процесс Node; горизонтальное масштабирование потребует общего rate-limit/БД.
- `node:sqlite` в Node 24 может печатать experimental warning — это ожидаемо.

## Проверки

- `server/test/server.test.mjs` — 34 assertion: регистрация, логин, неверный пароль, rate limit, consent version, PII rejection, admin auth, лицензия, переименование профиля, смена пароля, список сессий, отзыв одной/всех чужих сессий, retention.
- Desktop: `shots/230...243`, тесты входа/удаления/переименования/смены пароля, списка сессий и очереди.
- Живой тест: `desktop@underworld.test`, ID `a299810be5924dd98402fe66dd6c97a2` (только dev).

## Связанное

- [[01 Architecture]]
- [[03 Pro and Licensing]]
- [[05 Deployment]]
