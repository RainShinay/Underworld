---
tags: [underworld, deployment, ops]
---

# Деплой

## Компоненты

| Компонент | Технология | Артефакт |
|---|---|---|
| Desktop | Electron 37 + Vite | NSIS `.exe` + portable `.7z` |
| API | Node 24 + node:sqlite | Docker `node:24-alpine` |
| Site | статический HTML/CSS/JS | папка `site/` |
| TLS/reverse proxy | Caddy 2 | контейнер |

## Решение: бесплатный старт

Для **тестового стенда без реальных покупателей** выбрана **одна VM Oracle Cloud Always Free (ARM, Ubuntu 24.04)**. Она запускает текущий `deploy/docker-compose.yml`: Caddy + сайт + Node API + SQLite. Код и образы не меняются; `node:24-alpine` и Caddy multi-arch. Полная инструкция — `deploy/free/README.md`.

> **Юридическая граница:** Oracle — зарубежный хостинг. Не хранить здесь PII покупателей, не принимать оплаты и не выдавать платные ключи. Коммерческий API+SQLite — только российский VPS.

Почему: нулевая цена для теста, один домен, нет второго бэкенда; переезд на российский платный VPS — это копирование `data/`, `secrets/`, `.env` и смена A-записи. Ограничения: карта для верификации, возможный `Out of host capacity`, риск reclaim простаивающей Always Free VM, отсутствие SLA. Поэтому бэкапы и внешний uptime-монитор обязательны, а «бесплатно навсегда» в публичных обещаниях не пишем.

Fallback без Oracle: только статический сайт на Cloudflare Pages; аккаунты/API ждут VPS. Приложение работает локально без API.

## Быстрый старт

~~~bash
cd deploy
cp .env.example .env
# заполнить SITE_DOMAIN, ACME_EMAIL, ADMIN_TOKEN, SITE_ORIGIN
mkdir -p data secrets
cp ~/.underworld-secrets/license-private.pem secrets/
docker compose up -d --build
curl -fsS https://<домен>/api/health
~~~

Caddy отдаёт `site/` и проксирует `/api/*` на `api:8787`. Порты 80/443, TLS автоматически. API не публикуется наружу.

## Переменные

`SITE_DOMAIN`, `ACME_EMAIL`, `SITE_ORIGIN`, `ADMIN_TOKEN`, `LICENSE_PRIVATE_KEY_PATH`, `TELEMETRY_RETENTION_DAYS`, `DB_PATH`, `HOST`, `PORT`.

Секреты: `deploy/.env`, `deploy/secrets/` — в `.gitignore`. Права `600`.

## Релиз Windows

`.github/workflows/release.yml`: pnpm 10, Node 24, typecheck, `pnpm build:win`, артефакты в `dist/`, загрузка artifact; по тегу `v*` — GitHub Release. Подпись не настроена, поэтому сборка unsigned; `CSC_IDENTITY_AUTO_DISCOVERY=false`. Не добавляйте фиктивный сертификат.

Иконка: `build/icon.ico` (16–256 px), подключена как `win.icon`. На Windows без admin распаковка winCodeSign может упасть на symlink — нужен Developer Mode или CI. Локальный обход без symlink-прав: `--dir` + `-c.win.signAndEditExecutable=false`, затем `rcedit` (иконка/версии/`requireAdministrator`) и `--prepackaged` для `nsis`/`7z`.

**Ловушка упаковки:** electron-builder 26 + pnpm не кладёт транзитивный `ms` от `debug`/`https-proxy-agent`; приложение падает с `Cannot find module 'ms'`. `ms` держать прямой зависимостью. Актуальные артефакты: NSIS 87,2 МБ, portable 79,4 МБ; SHA-256 — в `docs/HANDOFF.md`. Оба unsigned.

Установщик требует администратора (WinDivert/hosts/WARP). Это описано в README и на сайте.

## Бэкапы

`server/scripts/backup.mjs` делает `VACUUM INTO` в `data/backups`, хранит 14 дней (`BACKUP_KEEP_DAYS`). Запуск:

~~~bash
docker compose exec api node scripts/backup.mjs
~~~

Восстановление: остановить api, заменить `data/underworld.db`, запустить. Копии хранить вне сервера.

## Обновление

`git pull && docker compose build api && docker compose up -d api`. Схема идемпотентна; перед обновлением — бэкап.

## Мониторинг

- `/api/health` каждые 30 с.
- Логи `docker compose logs -f api`.
- Диск и размер БД; WAL растёт при нагрузке.
- 5xx и `RATE_LIMITED` — сигнал атаки/бота.

## Юридическое

Перед публикацией заменить плейсхолдеры оператора в `privacy.html`/`terms.html`, проверить 152-ФЗ при обработке e-mail, опубликовать политику и оферту. Это не юридическая консультация.

## Связанное

- [[04 Accounts and Telemetry]]
- [[adr/0002 Static site and zero-dependency API]]
