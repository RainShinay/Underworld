<div align="center">

<img src="site/assets/favicon.svg" width="76" alt="Underworld" />

# UNDERWORLD

**Спокойный контроль над соединением для Windows.**

Telegram WS, Zapret, Cloudflare WARP, hosts и диагностика — в одном интерфейсе.
Бесплатная база. Честный Pro. Анонимная статистика только по согласию.

[![Windows](https://img.shields.io/badge/Windows-10%2F11%20x64-0078D4?logo=windows&logoColor=white)](#установка)
[![Electron](https://img.shields.io/badge/Electron-37-2B2E3A?logo=electron&logoColor=9FEAF9)](#стек)
[![React](https://img.shields.io/badge/React-19-20232A?logo=react&logoColor=61DAFB)](#стек)
[![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white)](#стек)
[![License](https://img.shields.io/badge/лицензия-проприетарная-8A8F98)](#лицензия)

[Сайт](site/index.html) · [Документация](docs/HANDOFF.md) · [Дорожная карта](docs/ROADMAP.md) · [Приватность](site/privacy.html)

</div>

![Главный экран Underworld](site/assets/home.png)

## Что это

Underworld — не «ещё один VPN». Это локальный центр управления инструментами, которые уже работают на вашей машине: прокси Telegram, обход через Zapret, SOCKS5 через Cloudflare WARP, генератор hosts и диагностика. Приложение не подменяет результат: если порт не слушает или WARP недоступен — вы увидите это, а не зелёную галочку.

- **Без аккаунта для базовых функций.** Скачал, запустил, подключился.
- **Ключи и конфиги — локально.** Лицензия Pro проверяется офлайн по подписи Ed25519.
- **Никакой телеметрии по умолчанию.** Отдельный тумблер и отдельное согласие.
- **Аккаунт — по желанию.** Локальный режим остаётся полноценным; вход нужен только для профиля.
- **Русский, English, 中文.** Полная локализация интерфейса.
- **Один визуальный язык.** Neon-темы, живые состояния, аккуратные пустые состояния.

## Возможности

| Модуль | Что делает |
|---|---|
| **TG WS Proxy** | Локальный прокси с FakeTLS, пулом соединений, портом и логами. |
| **Zapret** | Установка сборки, выбор стратегий, тесты и применение. |
| **Cloudflare WARP** | SOCKS5 через WARP+, endpoint вручную или автовыбор (Pro). |
| **Hosts** | Генерация, резервные копии и безопасное применение. |
| **Подписки** | Импорт, шаблоны маршрутизации, несколько аккаунтов. |
| **Диагностика** | DNS, доступность сервисов, права, порты, версии компонентов. |
| **Underworld Pro** | Офлайн-лицензия, автоматизация, экспорт отчёта в JSON. |
| **Аккаунт** | Опциональный профиль, облачный статус, устройства и сессии, согласие на статистику. |

### Pro без иллюзий

Базовые функции не ограничены. Pro добавляет две реальные вещи:

1. **Автовыбор самого быстрого WARP endpoint** по RTT.
2. **Экспорт диагностики в JSON** без ключей и конфигурации.

Права проверяются в main-процессе (<code>requirePro</code>), а не только в интерфейсе. Оплата на сайте пока не подключена — мы не имитируем покупку. Демо-ключ для проверки лежит вне репозитория у владельца сборки.

## Стек

- **Electron 37** + **electron-vite 4** — desktop-оболочка и сборка.
- **React 19** + **TypeScript** + **Tailwind 4** + **Framer Motion**.
- **Zustand** — состояние; IPC — через типизированный preload.
- **Ed25519** (<code>node:crypto</code>) — офлайн-лицензии.
- **Electron safeStorage** — токен сессии шифруется ОС и не попадает в renderer.
- **Playwright** — интерактивные проверки Electron.
- **Node 24 + node:sqlite** — сервер аккаунтов/статистики без npm-зависимостей (см. <code>server/</code>).

Полный разбор архитектуры — в [docs/obsidian/Underworld/01 Architecture.md](docs/obsidian/Underworld/01%20Architecture.md).

## Установка

Скачайте установщик на странице релизов после публикации или соберите сами:

```bash
pnpm install
pnpm build:win
```

Артефакты появятся в <code>dist/</code>: установщик NSIS и portable-архив.

> Установщик пока не подписан code signing — Windows SmartScreen может показать предупреждение. Для локальной сборки без прав администратора включите Developer Mode: electron-builder распаковывает winCodeSign с симлинками. В GitHub Actions среда обычно это позволяет.

> Для Zapret (WinDivert), WARP и изменения hosts приложение требует прав администратора. Это ожидаемое поведение, а не баг.

## Разработка

```bash
pnpm install
pnpm dev            # electron-vite dev
pnpm typecheck      # tsc для node + web
pnpm lint
pnpm build:win      # сборка Windows-артефактов
```

Если <code>npm.cmd</code>/<code>pnpm.cmd</code> в вашем окружении падают с <code>EINVAL</code>, запускайте инструменты напрямую через <code>node</code> — команды есть в [docs/HANDOFF.md](docs/HANDOFF.md).

### Проверки перед релизом

```bash
D:/nodejs/node.exe node_modules/typescript/bin/tsc --noEmit -p tsconfig.node.json --composite false
D:/nodejs/node.exe node_modules/typescript/bin/tsc --noEmit -p tsconfig.web.json --composite false
D:/nodejs/node.exe node_modules/electron-vite/bin/electron-vite.js build
```

Плюс интерактивный аудит маршрутов: скрипты Playwright лежат в <code>shots/</code>; пути к Electron и Playwright в них правятся под свою машину.

## Приватность

- По умолчанию приложение не отправляет аналитику.
- При включении отправляются только версия, ОС, язык, названия экранов и обезличенные коды ошибок.
- Никаких ключей, конфигов, e-mail, доменов и трафика.
- Сырые события хранятся до 90 дней.
- Политика: [site/privacy.html](site/privacy.html).

Серверная часть статистики и аккаунтов лежит в <code>server/</code> и не требует npm-зависимостей:

```bash
cd server
PORT=8787 DB_PATH=./data/dev.db \
  ADMIN_TOKEN=dev-admin \
  SITE_ORIGIN=http://127.0.0.1:4173 \
  node src/server.mjs
```

В приложении укажите <code>http://127.0.0.1:8787</code> на странице «Аккаунт» или задайте <code>UNDERWORLD_API_URL</code>. Без адреса интерфейс честно пишет, что облако не настроено, и не имитирует вход.

### Что хранит облако

- E-mail, имя, scrypt-хэш пароля и сессии — только если вы создали аккаунт.
- Анонимные события — только после отдельного согласия; без e-mail, IP, ключей и трафика.
- Pro-лицензия остаётся офлайн и не привязана к аккаунту.

Токен сессии хранится в main-процессе, шифруется <code>safeStorage</code> и удаляется при выходе. Сырые события статистики удаляются через 90 дней.

## Деплой

- Статический сайт — <code>site/</code>, без сборщика.
- Docker-стек сайта и API — <code>deploy/</code>.
- Бесплатный старт: одна VM Oracle Always Free (ARM) + Docker Compose; позже — платный VPS без переписывания. Инструкция: [deploy/free/README.md](deploy/free/README.md).
- GitHub Actions собирает Windows-релиз по тегу.
- Общая инструкция: [deploy/README.md](deploy/README.md).

## Документация

- [HANDOFF](docs/HANDOFF.md) — состояние проекта и подводные камни.
- [ROADMAP](docs/ROADMAP.md) — этапы и backlog.
- [Obsidian vault](docs/obsidian/Underworld/00%20Underworld%20MOC.md) — карта проекта, решения, архитектура.
- [Site README](site/README.md) — как заполнить ссылки и задеплоить лендинг.
- [CHANGELOG](CHANGELOG.md) — что вошло в 1.0.0.
- [SECURITY](SECURITY.md) — как сообщить об уязвимости.

## Лицензия

Исходный код и бренд Underworld — проприетарные. Копирование, перепродажа и распространение сборок без разрешения запрещены. Сторонние компоненты (Zapret, WARP+, Telegram WS Proxy) распространяются по своим лицензиям.

Underworld не является VPN-провайдером и не гарантирует доступ к конкретным сервисам. Используйте инструменты в рамках закона и правил вашего провайдера.
