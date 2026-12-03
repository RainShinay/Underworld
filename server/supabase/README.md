# Supabase + Vercel — временная схема

Статус: **проект Supabase создан, схема применена; API пока работает на SQLite.**

- Проект: `underworld`, ref `tjzdisavbtthitimzlso`, регион `eu-central-1`.
- URL: <https://tjzdisavbtthitimzlso.supabase.co>
- Проверено: 11 таблиц, 20 SKU, RLS включён на всех таблицах, триггер
  `on_auth_user_created` создан.

Это осознанно: сервер содержит scrypt-пароли, HMAC-ключи, Ed25519-подписи и
device authorization, которые нельзя безопасно заменить одним переключением
DB_URL. Сначала переносится схема и адаптер, затем трафик. Сайт уже задеплоен
на Vercel и обращается к API по HTTPS.

## 1. Supabase

1. Проект создан в Supabase, регион Frankfurt (`eu-central-1`).
2. `server/supabase/schema.sql` применён. Файл идемпотентен: после изменений
   его можно выполнить повторно в SQL Editor.
3. Authentication → Providers → Email пока не обязателен: приложение
   использует собственные шестизначные коды через Resend, а не Supabase magic
   link. Пароли остаются в API до миграции.
4. Возьмите Project URL, anon public key, service_role key. Последний
   **нельзя** отдавать в браузер или Android.
5. В API добавьте переменные (адаптер должен читать их, текущий SQLite-сервер
   их игнорирует):

```
SUPABASE_URL=https://tjzdisavbtthitimzlso.supabase.co
SUPABASE_SERVICE_ROLE_KEY=<service-role>
SUPABASE_ANON_KEY=<anon>
```

### Что уже перенесено в схему

| SQLite | Postgres |
| --- | --- |
| accounts | profiles + auth.users |
| sessions | Supabase Auth (JWT); серверные токены — временно |
| subscriptions (поля plan) | profiles.plan + subscriptions |
| products | products (20 SKU засеяны) |
| license_keys | license_keys (только hash/prefix/last4) |
| license_activations | license_activations |
| license_events | license_events |
| orders | orders |
| telemetry_events | telemetry_events |
| email_codes | email_codes |
| device_authorizations | device_authorizations |
| admin_audit | admin_audit |

### RLS

Включён на всех таблицах. Браузеру разрешено читать только свой профиль и
активные товары; писать — ничего. Ключи, заказы и телеметрию читает и пишет
только service role через API. Это защищает даже при XSS на статическом сайте:
токен из localStorage не даст доступ к чужим лицензиям.

## 2. Vercel (только фронтенд)

Прод: <https://underworld-nu.vercel.app>. Проект Vercel: `underworld`.

1. Проект создан и задеплоен из папки `site/`. При обновлении:
   `npx vercel deploy --prod --yes --project underworld` из `site/`.
2. Настройки: Root Directory — `site`; Framework Preset — Other; Build Command — пусто; Output Directory — `.`.
3. Когда API будет развёрнут, укажите его публичный HTTPS-адрес в `site/config.js`:

```js
apiUrl: "https://api.example.com"
```

4. На API задайте:

```
SITE_ORIGIN=https://underworld-nu.vercel.app
PUBLIC_SITE_URL=https://underworld-nu.vercel.app
```

5. Проверьте: `/account`, вход по коду, подтверждение устройства, trial,
   переключатель диагностики, удаление аккаунта.

Vercel не запускает `server.mjs` с SQLite: serverless-функции не имеют
постоянного диска. Поэтому сайт — на Vercel, API — на Node-хосте с диском
(Render/Railway/Fly/VPS) либо после миграции — на Supabase + отдельные
функции. Не размещайте service-role key в `site/`.

## 3. Порядок миграции API на Supabase

1. Добавить адаптер `server/src/storage/supabase.mjs` с теми же именами
   запросов, что у `q` в `server.mjs`.
2. Прогнать `server/test/server.test.mjs` на тестовом Supabase-проекте
   (RLS не должен ломать service-role запросы).
3. Перенести данные: сгенерировать `profiles` из `auth.users`, ключи — только
   hash, пароли — принудительный сброс (scrypt → Supabase Auth).
4. Включить Supabase Auth для Android: PKCE + custom scheme, затем убрать
   собственные `email_codes`/device-authorization (или оставить как fallback).
5. Только после этого выключить SQLite. Обратной совместимости токенов нет:
   все сессии придётся перевыпустить.

## 4. Ограничения текущего прототипа

- Платёжной интеграции нет: заказ создаётся, оплата подтверждается вручную,
  ключ выдаётся из админки. Не показывайте пользователю «оплачено» до
  фактического подтверждения.
- HTTPS обязателен: release-сборка Android блокирует cleartext.
- Supabase-схема не содержит паролей. Это сделано намеренно; не добавляйте
  колонку password_hash в `profiles`.
