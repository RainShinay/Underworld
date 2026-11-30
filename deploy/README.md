# Deployment

Underworld состоит из двух независимых частей:

| Часть | Что это | Куда деплоить |
|---|---|---|
| Desktop | Electron-приложение для Windows | GitHub Releases / сайт |
| API + site | Node 24 API (аккаунты, статистика, лицензии) и статический лендинг | VM/VPS + Docker + Caddy |

Приложение полностью работает без API. Облако включается только если в настройках указан адрес и пользователь сам решил войти.

## 0. Бесплатный старт

Выбранная схема на первый этап — **одна VM Oracle Cloud Always Free (ARM)** с этим же Compose: сайт, API, SQLite и Caddy. Платный VPS позже подключается переносом базы и DNS, без переписывания кода. Пошаговая инструкция, ограничения и переезд: [free/README.md](free/README.md).

Это ещё не развёрнутый сервер: документация описывает подготовку. Не публикуйте ссылки на скачивание, пока релизные файлы недоступны.

## 1. Требования

- Linux VM/VPS (2 ГБ RAM достаточно для тысяч аккаунтов; статистика — SQLite). Для бесплатного старта — Oracle Always Free ARM, см. [free/README.md](free/README.md).
- Docker Engine 27+ и Compose v2.
- Домен, A/AAAA-запись которого указывает на сервер.
- Свободные порты 80 и 443.

## 2. Подготовка

```bash
cd deploy
cp .env.example .env
openssl rand -hex 32          # вставьте в ADMIN_TOKEN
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

Положите приватный ключ Ed25519 в `deploy/secrets/license-private.pem`. Он никогда не коммитится и не попадает в образ:

```bash
cp ~/.underworld-secrets/license-private.pem deploy/secrets/license-private.pem
chmod 600 deploy/secrets/license-private.pem
```

Без ключа API работает, но `POST /api/admin/licenses` вернёт ошибку — это лучше, чем подписывать лицензии временным ключом.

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

## 5. Выдача Pro-лицензии

```bash
curl -fsS -X POST https://<домен>/api/admin/licenses \
  -H "authorization: Bearer $ADMIN_TOKEN" \
  -H 'content-type: application/json' \
  -d '{"email":"you@example.com","days":365,"features":["warp-auto","diagnostics-export"]}'
```

Ответ содержит `key` формата `UW1.<payload>.<signature>`. Ключ проверяется офлайн в приложении, поэтому API не нужен для работы Pro. Никогда не отправляйте приватный ключ на клиент.

## 6. Бэкапы

SQLite лежит в `deploy/data/underworld.db`. Онлайн-снимок без остановки API:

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
