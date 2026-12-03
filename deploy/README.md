# Deployment

Underworld состоит из двух независимых частей:

| Часть | Что это | Куда деплоить |
|---|---|---|
| Desktop | Electron-приложение для Windows | GitHub Releases / сайт |
| API + site | Node 24 API (аккаунты, статистика, лицензии) и статический лендинг | Российский VM/VPS + Docker + Caddy; зарубежный хостинг — только тест без PII |

Бесплатные функции работают без API. Облако включается только если в настройках указан адрес и пользователь сам решил войти. Ручные ключи `UW-…` требуют API; офлайн-ключи `UW1.…` проверяются без сети.

## 0. Бесплатный старт и юридическая граница

Для **тестового стенда без реальных покупателей** можно поднять одну VM
Oracle Cloud Always Free (ARM) с этим Compose: сайт, API, SQLite (или Supabase Postgres) и Caddy.
Пошаговая инструкция: [free/README.md](free/README.md).

> **Для коммерческого запуска API и база с PII/заказами должны быть в
> России.** Зарубежная VM допустима только для статического теста или
> демо без персональных данных, реальных оплат и выдачи платных ключей.
> Перед продажами перенесите API+SQLite на российский VPS; домен и Compose
> при этом не меняются.

Это ещё не развёрнутый сервер: документация описывает подготовку. Не публикуйте ссылки на скачивание, пока релизные файлы недоступны.

## 1. Требования

- Linux VM/VPS (2 ГБ RAM достаточно для тысяч аккаунтов; статистика — SQLite или Supabase Postgres). Для бесплатного старта — Oracle Always Free ARM, см. [free/README.md](free/README.md).
- Docker Engine 27+ и Compose v2.
- Домен, A/AAAA-запись которого указывает на сервер.
- Свободные порты 80 и 443.

## 2. Подготовка

```bash
cd deploy
cp .env.example .env
openssl rand -hex 32          # вставьте в ADMIN_TOKEN
openssl rand -hex 32          # вставьте в LICENSE_KEY_PEPPER (отдельный секрет)
mkdir -p data secrets
chmod 700 secrets
# контейнер работает под uid 1000 (node) и должен писать в bind-mount
sudo chown -R 1000:1000 data
```

Заполните `.env`:

- `SITE_DOMAIN` — реальный домен.
- `ACME_EMAIL` — почта для Let's Encrypt.
- `SITE_ORIGIN` — `https://<домен>` (CORS для лендинга).
- `ADMIN_TOKEN` — случайные 32+ байта. Это единственный доступ к админ-эндпоинтам.
- `LICENSE_PRIVATE_KEY_PATH` — путь **внутри контейнера**, по умолчанию `/run/secrets/license-private.pem`.
- `LICENSE_KEY_PEPPER` — отдельный HMAC-секрет для хешей ручных ключей. Без него выпуск ключей отвечает `503 KEY_PEPPER_MISSING`. После первой выдачи не менять: иначе перестанут находиться уже выданные ключи.
- `LICENSE_RETENTION_DAYS` — срок хранения записи ключа после окончания/отзыва (по умолчанию 365). `ADMIN_AUDIT_RETENTION_DAYS` — аудит (730). `TELEMETRY_RETENTION_DAYS` — статистика (90). Очистка запускается при старте и раз в сутки; вручную — `POST /api/admin/retention`.
- API не публикуется наружу: только Caddy. `TRUST_PROXY=1` уже задан в compose, чтобы лимиты считались по клиенту, а не по одному IP прокси. Не открывайте порт 8787 напрямую.
- **Supabase Postgres (необязательно).** Если задан `SUPABASE_DB_URL`, SQLite
  игнорируется. Возьмите pooler-строку Supabase (порт 6543), задайте
  `SUPABASE_DB_SCHEMA=underworld` и на первом запуске
  `SUPABASE_AUTO_MIGRATE=1` (потом можно 0). Схема и ограничения —
  `server/supabase/README.md`. Без URL всё работает как раньше, на SQLite.

Положите приватный ключ Ed25519 в `deploy/secrets/license-private.pem`. Он никогда не коммитится и не попадает в образ:

```bash
cp ~/.underworld-secrets/license-private.pem deploy/secrets/license-private.pem
chmod 600 deploy/secrets/license-private.pem
```

Без приватного ключа API работает, но активация и legacy-выдача
`/api/admin/licenses` вернут `503 LICENSE_KEY_MISSING`. Не продавайте ключи,
пока ключ не положен: выпустить запись в реестре можно, а подписать лицензию
нечем.

## 3. Запуск

```bash
docker compose up -d --build
docker compose ps
curl -fsS https://<домен>/api/health
```

Caddy автоматически получит TLS-сертификат и будет отдавать:

- `/` и юридические страницы из `site/`;
- `/api/*` — в контейнер `api:8787`.

Логи:

```bash
docker compose logs -f api
docker compose logs -f caddy
```

## 4. Проверка

```bash
# Регистрация (замените значения)
curl -fsS -X POST https://<домен>/api/auth/register \
  -H 'content-type: application/json' \
  -d '{"email":"you@example.com","password":"correct-horse-battery","name":"You","acceptTerms":true}'

# Статистика (только с админ-токеном)
curl -fsS https://<домен>/api/admin/stats \
  -H "authorization: Bearer $ADMIN_TOKEN"
```

Ожидаемо: `accounts.total` растёт, `telemetry.events24h` появляется только после явного согласия в приложении.

## 5. Ручные ключи Pro

Откройте `https://<домен>/admin`, войдите с `ADMIN_TOKEN` и выпустите ключ
в разделе «Ключи». Тот же выпуск через API:

```bash
curl -fsS -X POST https://<домен>/api/admin/keys \
  -H "authorization: Bearer $ADMIN_TOKEN" \
  -H 'content-type: application/json' \
  -d '{"productId":"pro-365-1","count":1,"email":"buyer@example.com","note":"order #1"}'
```

Ответ содержит `keys[].key` формата `UW-XXXXX-XXXXX-XXXXX-XXXXX`.
Это **единственный показ**: сервер хранит только HMAC-хеш, префикс и last4.
Скопируйте ключ и передайте покупателю; в приложении он активируется онлайн,
занимает слот устройства и дальше проверяется локально.

Для работы такого ключа приложение должно знать адрес API. Соберите установщик
с тем же origin:

```bash
UNDERWORLD_API_URL=https://<домен> pnpm build:win
```

Адрес зашивается в production-сборку. Без него кнопка активации честно пишет,
что сервер не настроен; бесплатные функции продолжают работать.

`/api/admin/licenses` остаётся для старых офлайн-ключей `UW1.…`. Они не
занимают слоты и не отзываются через реестр — используйте их только как
совместимый fallback. Никогда не отправляйте приватный ключ на клиент.

## 6. Бэкапы

SQLite лежит в `deploy/data/underworld.db`. Онлайн-снимок без остановки API:

> Если включён `SUPABASE_DB_URL`, этот скрипт не затрагивает рабочую базу.
> Используйте бэкапы Supabase/PITR или `pg_dump` с pooler-строкой.

```bash
docker compose exec api node scripts/backup.mjs
ls -lh deploy/data/backups
```

Скрипт использует `VACUUM INTO`, хранит 14 дней (настраивается `BACKUP_KEEP_DAYS`) и не требует `sqlite3` в образе.

Восстановление:

```bash
docker compose stop api
cp deploy/data/backups/underworld-<stamp>.db deploy/data/underworld.db
docker compose start api
```

Дополнительно храните копии вне сервера (S3, restic, второй VPS). Бэкап на том же диске не защищает от потери сервера.

## 7. Ретеншн статистики

```bash
curl -fsS -X POST https://<домен>/api/admin/retention \
  -H "authorization: Bearer $ADMIN_TOKEN"
```

Ретеншн также применяется при старте API: события старше `TELEMETRY_RETENTION_DAYS` удаляются. Политика обещает 90 дней — не увеличивайте значение без обновления политики и согласия.

## 8. Обновление и откат

```bash
git pull
docker compose build api
docker compose up -d api
```

Перед обновлением сделайте бэкап. Откат: верните предыдущий git-тег/коммит и пересоберите `api`; база совместима, потому что схема создаётся идемпотентно (`CREATE TABLE IF NOT EXISTS`).

## 9. Безопасность

- `ADMIN_TOKEN` не хранится в коде и не попадает в логи.
- Пароли: scrypt с солью; токены сессий — SHA-256-хэши в базе.
- IP-адреса не сохраняются; rate limit — в памяти процесса.
- API принимает тело до 64 КБ и отклоняет PII-ключи в статистике.
- TLS обязателен; HTTP разрешён только для localhost при разработке.
- Не открывайте порт 8787 наружу — только Caddy.
- Ограничьте доступ к `deploy/secrets` и `deploy/.env` правами `600`.
- Для публичного проекта добавьте мониторинг `/api/health` и алерт на диск/ошибки 5xx.

## 10. Юридические заметки

Лендинг и политика находятся в `site/`. Перед публикацией замените плейсхолдеры оператора (ИП/юрлицо, ИНН, адрес, e-mail) в `privacy.html` и `terms.html`. Это шаблон, а не юридическая консультация. Для РФ проверьте требования 152-ФЗ и уведомление Роскомнадзора, если обрабатываете персональные данные (e-mail аккаунтов). Анонимная статистика не содержит e-mail, но политика всё равно должна быть опубликована.

## 11. Локальная разработка без Docker

```bash
cd server
PORT=8787 DB_PATH=./data/dev.db \
  SITE_ORIGIN=http://127.0.0.1:4173 \
  ADMIN_TOKEN=dev-admin \
  LICENSE_PRIVATE_KEY_PATH=~/.underworld-secrets/license-private.pem \
  node src/server.mjs
```

Тесты:

```bash
TEST_LICENSE_KEY=~/.underworld-secrets/license-private.pem \
  node test/server.test.mjs
```

Для desktop-разработки:

```bash
UNDERWORLD_API_URL=http://127.0.0.1:8787 npm run dev
```

Или укажите адрес на странице «Аккаунт» — он сохранится в `config.yaml`. Токен сессии хранится в main-процессе, шифруется `safeStorage` и никогда не передаётся renderer-у.
