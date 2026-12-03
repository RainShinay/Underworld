# Supabase Postgres для API

Статус на 2026-12-03: адаптер реализован и проверен. API умеет работать с
SQLite (по умолчанию) или с Postgres/Supabase. Полный набор API-тестов
(`server/test/server.test.mjs`) проходит на обоих бэкендах; на Supabase —
на отдельной тестовой схеме. В рабочей схеме `underworld` созданы 11 таблиц
и засеяны 20 SKU; smoke-проверка `/api/health` и `/api/license/products`
прошла.

Важно: это **не** Supabase Auth и не PostgREST. API по-прежнему сам хранит
scrypt-пароли, сессии, HMAC-хеши ключей и Ed25519-подписи. Supabase здесь —
только управляемый Postgres. Схема API изолирована в `underworld`; таблицы
`public.profiles`/`auth.users` из `schema.sql` текущим API не используются.

## 1. Подключение

1. В Supabase: **Connect** → **Connection pooler** → строка для приложения.
   Для API нужен pooler, а не прямой `db.<ref>.supabase.co` (у прямого хоста
   часто только IPv6).
2. Рабочие параметры проекта `underworld`:
   - ref: `tjzdisavbtthitimzlso`, регион `eu-central-1`;
   - pooler host: `aws-0-eu-central-1.pooler.supabase.com`, порт `6543`;
   - пользователь: `postgres.tjzdisavbtthitimzlso`.
3. Пароль БД в URL должен быть percent-encoded. Строка вида:

```
postgresql://postgres.<ref>:<url-encoded-password>@aws-0-eu-central-1.pooler.supabase.com:6543/postgres
```

4. Задайте переменные окружения API:

| Переменная | Значение |
| --- | --- |
| `SUPABASE_DB_URL` | pooler-строка; если пусто — используется SQLite |
| `SUPABASE_DB_SCHEMA` | `underworld` (по умолчанию) |
| `SUPABASE_AUTO_MIGRATE` | `1` — применить `api_schema.sql` при старте; после первого запуска можно `0` |
| `SUPABASE_DB_SSL` | `1` для Supabase, `0` — только локальный Postgres |
| `DB_POOL_SIZE` | размер пула, по умолчанию `10` |

Для Supabase-режима нужен пакет `pg`: выполните `cd server && npm install` (Dockerfile делает это сам). SQLite-режим работает без него.

Пароль и `SUPABASE_DB_URL` — серверные секреты. Не добавляйте их в `site/`,
Android или Git. Anon/service-role ключи этому API не нужны.

## 2. Схема

- `api_schema.sql` — таблицы API в отдельной схеме: `accounts`, `sessions`,
  `telemetry_events`, `products`, `license_keys`, `license_activations`,
  `license_events`, `admin_audit`, `orders`, `email_codes`,
  `device_authorizations`.
- Файл идемпотентен. Применить вручную:

```bash
cd server
SUPABASE_DB_URL=... SUPABASE_DB_SCHEMA=underworld npm run migrate:supabase
```

или один раз запустить API с `SUPABASE_AUTO_MIGRATE=1`.
- Схема не публикуется через PostgREST. Права `anon`/`authenticated` на неё
  отозваны; API подключается pooler-пользователем с правами владельца.
- `schema.sql` — отдельный задел под будущий Supabase Auth (profiles, RLS,
  триггер `on_auth_user_created`). Он не описывает текущие таблицы API и не
  должен применяться вместо `api_schema.sql`.

## 3. Тесты

Полный набор тестов можно направить в одноразовую схему Supabase. Имя схемы
обязано начинаться с `underworld_test_`; тест сам создаёт таблицы и наполняет
их.

```bash
cd server
TEST_SUPABASE_DB_URL="postgresql://..." \
TEST_SUPABASE_DB_SCHEMA=underworld_test_api \
npm test
```

После прогона удалите тестовую схему:

```sql
drop schema if exists underworld_test_api cascade;
```

Обычный `npm test` без этих переменных проверяет SQLite и не трогает
Supabase.

## 4. Как устроен адаптер

- `server/src/storage.mjs` выбирает SQLite или Postgres по `SUPABASE_DB_URL`.
- Интерфейс повторяет `prepare().get/all/run`, `exec`, `transaction`, `close`;
  вызовы в `server.mjs` асинхронные.
- Postgres: `pg.Pool`, `search_path=<schema>,public`, транзакции через
  выделенный клиент и `AsyncLocalStorage`.
- Плейсхолдеры `?` преобразуются в `$1…$n`; `bigint`/`numeric` возвращаются
  числами, чтобы API сохранял прежние типы.
- При старте есть несколько повторов на случай временной ошибки TLS у pooler.
- SQLite остаётся бэкендом по умолчанию. Автоматического переноса данных из
  существующего `underworld.db` нет: это отдельная задача (пароли, ключи,
  заказы). Сессии при переключении нужно перевыпустить.

## 5. Деплой

- Vercel обслуживает только статический `site/`. API с постоянным Postgres
  поднимается отдельно: VPS/Docker (см. `deploy/`) или другой Node-хост.
- Dockerfile устанавливает `pg` и копирует `supabase/api_schema.sql`.
- На API задайте `SITE_ORIGIN=https://underworld-nu.vercel.app`,
  `PUBLIC_SITE_URL`, `ADMIN_TOKEN`, `LICENSE_KEY_PEPPER`, `EMAIL_CODE_PEPPER`,
  Resend-переменные; `AUTH_DEV_CODES=0`.
- В `site/config.js` укажите публичный HTTPS-адрес API в `apiUrl` и
  пересоберите/передеплойте сайт.
- Serverless-функции с пулом соединений требуют осторожности: при большом
  трафике используйте pooler Supabase и ограничьте `DB_POOL_SIZE`.

## 6. Ограничения

- RLS для `underworld` не включён: доступ к схеме имеет только API. Не
  открывайте её в PostgREST и не выдавайте anon-ключ клиентам.
- Нет нагрузочного теста и проверкидлительной работы pooler под конкурентной
  нагрузкой. Перед продакшеном нужен мониторинг ошибок соединений и бэкапы
  Supabase/PITR.
- Платёжная интеграция по-прежнему ручная: заказ → Telegram → подтверждение
  в админке → выдача ключа. Supabase это не меняет.
