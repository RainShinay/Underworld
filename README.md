<div align="center">
  <img src="docs/media/favicon.svg" width="84" alt="Mesh 04 — знак Underworld" />
  <h1>UNDERWORLD</h1>
  <p><strong>Сеть под контролем.</strong><br />
  Telegram WS, Zapret, Cloudflare WARP, hosts и диагностика — в одном спокойном интерфейсе для Windows.</p>

  <p>
    <a href="#быстрый-старт"><img src="https://img.shields.io/badge/Windows-10%2F11-B8F36B?style=flat-square&labelColor=05070A&logo=windows&logoColor=B8F36B" alt="Windows 10/11" /></a>
    <a href="android/README.md"><img src="https://img.shields.io/badge/Android-companion-3DDC84?style=flat-square&labelColor=05070A&logo=android&logoColor=3DDC84" alt="Android companion" /></a>
    <a href="#стек"><img src="https://img.shields.io/badge/Electron-37-9FEAF9?style=flat-square&labelColor=05070A&logo=electron&logoColor=9FEAF9" alt="Electron 37" /></a>
    <a href="#стек"><img src="https://img.shields.io/badge/React-19-61DAFB?style=flat-square&labelColor=05070A&logo=react&logoColor=61DAFB" alt="React 19" /></a>
    <a href="#стек"><img src="https://img.shields.io/badge/TypeScript-strict-3178C6?style=flat-square&labelColor=05070A&logo=typescript&logoColor=white" alt="TypeScript strict" /></a>
    <a href="#лицензия"><img src="https://img.shields.io/badge/license-proprietary-8A8F98?style=flat-square&labelColor=05070A" alt="Proprietary license" /></a>
  </p>

  <p><a href="#возможности">Возможности</a> · <a href="#интерфейс">Интерфейс</a> · <a href="#underworld-pro">Pro</a> · <a href="#android-01">Android</a> · <a href="#быстрый-старт">Сборка</a> · <a href="#документация">Документация</a></p>
</div>

<img src="docs/media/hero.png" alt="Underworld: сеть под контролем — WARP, Psiphon и выбор страны" width="100%" />

> **Underworld — не VPN-сервис.** Это локальный пульт для сетевых инструментов Windows. Он не изображает подключение: показывает состояние, проверяет фактический выход и честно пишет, когда компонент ещё не установлен.

## Возможности

| Модуль | Что делает |
|---|---|
| **TG WS Proxy** | Локальный прокси с FakeTLS, пулом соединений, портом и логами. |
| **Zapret** | Установка сборки, выбор стратегий, тесты и применение. |
| **Cloudflare WARP** | SOCKS5 через WARP. Ручной endpoint или автовыбор по RTT (Pro). |
| **Регион без WARP+** | Режим Psiphon (`cfon`): выбор страны и сверка фактического LOC с ожидаемым. |
| **Hosts** | Генерация, резервные копии и безопасное применение записей. |
| **Подписки** | Импорт, шаблоны маршрутизации и несколько профилей. |
| **Данные и перенос** | Экспорт настроек без ключей и секретов, двухфазный импорт с предпросмотром и снимком; шифрованный бэкап профилей — Pro. |
| **Диагностика** | DNS, доступность сервисов, права, порты и версии компонентов. |
| **Игровые маршруты** | Бесплатный каталог 42 игр, поиск, жанры и избранное; замер RTT и сравнение — Pro. Реальные маршруты пока `planned`. |
| **Аккаунт** | Опциональный профиль, привязанные Pro-ключи, устройства и сессии. |
| **Автообновление** | Проверка GitHub Releases, фоновая загрузка, окно при входе и установка по кнопке. |

Базовые функции не требуют аккаунта и не ограничены по времени. Приложение работает локально; ключи и конфиги остаются на машине.

### Честные состояния

- Нет зелёной галочки, если порт не слушает или WARP недоступен.
- Нет телеметрии без отдельного согласия — и никаких ключей, конфигов, e-mail или трафика в событиях.
- Нет аккаунта по умолчанию: локальный режим остаётся полноценным.
- Русский, English и 中文 — полная локализация интерфейса.

## Интерфейс

<p align="center">
  <img src="docs/media/demo.gif" width="100%" alt="Короткий тур по Underworld: WARP, Pro и настройки" />
</p>
<p align="center"><sub>13 секунд: WARP, Pro и настройки. Запись с чистой установки — компоненты ставятся отдельно.</sub></p>

| Underworld Pro | Настройки |
|---|---|
| <img src="docs/media/app-pro.jpg" alt="Экран Underworld Pro: активация ключа и возможности" /> | <img src="docs/media/app-settings.jpg" alt="Настройки Underworld: язык, разделы и автопроверка обновлений" /> |

## Underworld Pro

Pro не отключает бесплатные функции. Он добавляет пять реальных вещей:

1. **Автовыбор самого быстрого WARP endpoint** по RTT.
2. **Замер RTT до сервисов игр** и сравнение до 5 избранных.
3. **Экспорт диагностики в JSON** без ключей и конфигурации.
4. **Шифрованный бэкап профилей и подписок** для переноса на другое устройство.
5. **Ранний доступ** к новым сетевым функциям.

| | Free | Pro |
|---|---|---|
| TG WS, Zapret, WARP, hosts, диагностика | ✓ | ✓ |
| Каталог игр, поиск, жанры и избранное | ✓ | ✓ |
| Ручной endpoint и выбор региона | ✓ | ✓ |
| Автовыбор endpoint по RTT | — | ✓ |
| RTT до сервисов игр и сравнение избранных | — | ✓ |
| Экспорт диагностики в JSON | — | ✓ |
| Экспорт настроек без секретов и двухфазный импорт | ✓ | ✓ |
| Шифрованный бэкап профилей и подписок | — | ✓ |
| Ранний доступ к новым сетевым функциям | — | ✓ |
| Цена | 0 ₽ | по конфигурации |

Права проверяются в main-процессе, а не только в интерфейсе. Лицензия подписана Ed25519 и проверяется офлайн; приватный ключ не попадает в клиент. Обычный экспорт конфигурации бесплатен, но не содержит ключ лицензии, секрет Telegram WS и ключ WARP — для полного переноса есть шифрованный бэкап профилей.

### Как купить

1. Выберите срок (30/90/365/3650 дней) и количество устройств (1–5) в [конфигураторе](https://underworld-nu.vercel.app/buy.html).
2. Кнопка покупки открывает Telegram-бота: он оформляет заказ и показывает цену.
3. Оплатите Stars или дождитесь ручного подтверждения — бот сам не подтверждает переводы.
4. API выпускает ключ `UW-…`, бот присылает его в личный чат. Активируйте ключ в приложении или привяжите к аккаунту.

> Прямой переписки с продавцом для покупки больше нет: заказ, оплата и выдача идут через бота. Сайт не списывает деньги и не показывает ложное «оплачено». Автоматический эквайринг, возвраты и автопродление пока не подключены. Новый срок — это новый ключ, дни не суммируются автоматически.

## Android 0.1

В [`android/`](android/README.md) — нативный клиент на Kotlin + Jetpack Compose: первый запуск с выбором анонимной диагностики, вход по паролю или через браузер (device authorization), тариф и 7-дневный trial Pro, привязка ключа, срок, слоты, устройства, каталог игр с честным TCP RTT, **WARP через WireGuard** и проверка фактического выхода по Cloudflare trace. Опционально — Shizuku для системной Private DNS.

**WARP — не анонимность и не обход блокировок.** В России он может не работать у провайдера; приложение покажет ошибку, а не зелёный статус. Zapret, Telegram-прокси и hosts на Android не реализованы. Игровые маршруты находятся в разработке: каталог показывает задержку, но не обещает ускорение. Release пока unsigned и не предназначен для распространения.

Личный кабинет доступен в приложении и в браузере: [underworld.app/account.html](https://underworld-nu.vercel.app/account.html) — вход по коду из письма, trial, лицензии, устройства, сессии и удаление аккаунта. API умеет работать с SQLite (по умолчанию) и Supabase Postgres; схема, настройка и ограничения — в [`server/supabase/README.md`](server/supabase/README.md).

## Быстрый старт

Нужны Windows 10/11 x64, Node 24 и pnpm.

```bash
pnpm install
pnpm dev          # electron-vite dev
pnpm typecheck    # tsc для node + web
pnpm lint
pnpm test:license # UW1/UW2 без Electron
pnpm test:server  # API аккаунтов и лицензий
```

### Сборка для Windows

```powershell
$env:UNDERWORLD_API_URL = "https://api.example.com"  # необязательно для Free
pnpm build:win
```

Артефакты появятся в `dist/`: NSIS-установщик и portable-архив. `UNDERWORLD_API_URL` нужен только для онлайн-активации ручных ключей; без него Free-функции работают, а интерфейс честно пишет, что облако не настроено.

> Установщик не подписан code signing — SmartScreen может предупредить. Для Zapret (WinDivert), WARP и изменения hosts нужны права администратора. Это ожидаемое поведение, а не баг.

## Стек

- **Electron 37** + **electron-vite 4** — desktop-оболочка и сборка.
- **React 19** + **TypeScript** + **Tailwind 4** + **Framer Motion**.
- **electron-updater** + GitHub Releases — фоновые обновления Windows-сборки.
- **Zustand** для состояния; IPC через типизированный preload.
- **Ed25519** (`node:crypto`) для офлайн-лицензий; **safeStorage** шифрует токен сессии.
- **Node 24 + node:sqlite / Postgres (`pg`)** для сервера аккаунтов и статистики; SQLite по умолчанию, Supabase — опционально.

Архитектура: [docs/obsidian/Underworld/01 Architecture.md](docs/obsidian/Underworld/01%20Architecture.md).

## Документация

- [HANDOFF](docs/HANDOFF.md) — состояние проекта и подводные камни.
- [RELEASE](docs/RELEASE.md) — чек-лист выпуска и чистой VM.
- [ROADMAP](docs/ROADMAP.md) — этапы и backlog.
- [Obsidian vault](docs/obsidian/Underworld/00%20Underworld%20MOC.md) — карта проекта, решения, архитектура.
- [REPOS](docs/REPOS.md) — три репозитория, роли и порядок выноса.
- [Telegram bot](https://github.com/RainShinay/Underworld-TG) — продажи Pro через Stars и ручное подтверждение (DEV ONLY).
- [Supabase + Vercel](server/supabase/README.md) — адаптер API, схема, тесты и деплой.
- [CHANGELOG](CHANGELOG.md) — что изменилось в 1.2.0.
- [SECURITY](SECURITY.md) — как сообщить об уязвимости.

## Приватность

Без явного согласия аналитика не отправляется: при первом запуске Android можно выбрать «Только необходимое», а в кабинете выбор меняется в любой момент. При включении отправляются только версия, ОС, язык, названия экранов и обезличенные коды ошибок — без ключей, конфигов, e-mail, доменов и трафика. Сырые события хранятся до 90 дней.

Подробнее: [политика конфиденциальности](https://underworld-nu.vercel.app/privacy).

## Лицензия

Исходный код и бренд Underworld — проприетарные. Копирование, перепродажа и распространение сборок без разрешения запрещены. Сторонние компоненты (Zapret, WARP, Telegram WS Proxy) распространяются по своим лицензиям.

Underworld не является VPN-провайдером и не гарантирует доступ к конкретным сервисам. Используйте инструменты в рамках закона и правил вашего провайдера.

---

<div align="center">
  <sub>Скачать: <a href="https://github.com/RainShinay/Underworld-Releases/releases/latest">GitHub Releases</a> · Покупка и поддержка — через Telegram-бота, вход на <a href="https://underworld-nu.vercel.app/buy.html">underworld-nu.vercel.app/buy.html</a></sub>
</div>
