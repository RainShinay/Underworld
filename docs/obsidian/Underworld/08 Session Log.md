---
tags: [underworld, log]
---

# Журнал сессий

## 2026-12-04 — аудит безопасности, Pro-гейт и игровые маршруты

- Сервер: `requireFeature()` — проверка тарифа на API, а не в UI. `/api/games/ping` теперь отдаёт `PRO_REQUIRED` бесплатному аккаунту (регрессия в `server.test.mjs`).
- Лимиты запросов стали durable и атомарными: таблица `underworld.rate_limits`, `INSERT … ON CONFLICT … RETURNING`; старая схема (in-memory) обходилась рестартами и несколькими инстансами, а падение storage давало 500.
- Исправлен биндинг параметров лимитера (`db.get(sql, [bucket, window])`): вариадический вызов ронял `/api/auth/*` в 500.
- Гонка claim лицензии закрыта атомарно (`changes` + `409 LICENSE_ALREADY_CLAIMED`), аудит пишется только победителю.
- `deepMerge` игнорирует `__proto__`/`constructor`/`prototype` — конфиг из YAML/JSON не может загрязнить прототип.
- Скачивание апдейтов компонентов: только HTTPS и хосты GitHub (`trusted-download.ts`), редиректы валидируются, размер ограничен (TG WS 128 МБ, Zapret 96 МБ, WARP 96 МБ), общий лимит распаковки 512 МБ, защита от `..`.
- `shell:openExternal` — белый список `https:` + `underworld.app`, `t.me`, `github.com`; учётные данные в URL запрещены.
- CSP приложения сузили: `img-src 'self' data:`, `media-src 'self' uw-media:`, `object-src/base-uri/form-action/frame-src 'none'`. Фон рисуется только через `uw-media:`.
- Регрессии API: чужой Origin не отражается в CORS, чужой preflight без allow-origin, `415` на non-JSON, path traversal `/assets/…` и `/admin/…` → 404.
- Новое: раздел «Игровые маршруты» в Диагностике — публичный каталог (10 игр) + RTT-замер через API. Замер закрыт Pro и на сервере, и в UI; выбор маршрутов помечен «в планах», без выдуманного ускорения.
- Проверки: `typecheck` 0, `test:server` — все проверки PASS, `build:win` собрал NSIS 83 МБ и portable 7z 76 МБ; запуск распакованной сборки: старт, трей, watchdog, проверка компонентов и апдейтера без ошибок (апдейтер получает 404, релизов на GitHub нет).
- Не сделано: push в `origin` (нет валидных учётных данных), публикация релиза, домен `underworld.app` не отвечает — ссылки на скачивание в `site/config.js` пусты.
## 2026-11-29

- UI v2: сайдбар, автоскрытие, неон (`line/duo/pulse/off`), плотные кнопки, фон с полиэдром.
- WARP: пресеты endpoint, режимы `direct/gool/cfon`, скан, фактический colo.
- Pro: офлайн Ed25519, страница активации, `warp-auto` и `diagnostics-export`, тесты FREE→PRO→FREE.
- Интерактивный аудит 8 маршрутов, ошибок 0.

## 2026-11-30

- Добавлены аккаунты: `/account`, вход/регистрация, удаление в два шага, endpoint, safeStorage.
- Профиль: переименование, смена пароля с завершением других сессий; ссылка из Настроек → Данные.
- Анонимная статистика: `telemetry.ts`, consent `2026-11-29`, очередь/flush, серверный API, UI-карточка.
- Сервер: 34 assertion PASS; живой тест `desktop@underworld.test`, 16 событий в БД.
- UI-тесты: logout/login, удаление одноразового аккаунта, переименование, смена пароля, список сессий с отзывом одной и всех чужих, восстановление desktop-аккаунта.
- Исправлен stale-статус телеметрии: опрос каждые 15 с; подтверждено обновление «Последняя отправка».
- Командная палитра: пункт «Аккаунт» с ключевыми словами ru/en/zh.
- Лендинг: 4 тарифа, Team-strip, OG-мета, 404, robots, legal.js (CSP-friendly).
- Деплой: Dockerfile, compose, Caddy, .env.example, backup.mjs, GitHub Actions (pnpm), README.
- Typecheck node/web 0, build 0, YAML parse OK, backup script OK.
- Windows packaging: NSIS + portable 7z собраны, брендовая иконка; rcedit локально требует symlink-права, CI — основной путь.
- Смена пароля, переименование профиля, удаление в два шага; settings-ссылка на /account.
- Privacy/terms: раздел об аккаунте, версия 1.1; убран горизонтальный overflow лендинга (`html/body overflow`).
- README: CHANGELOG/SECURITY, убраны личные пути; release workflow терпим к необязательным файлам.
- Сайдбар: плавный выезд 420 мс, сдвиг контента вправо, возврат в центр, без scrim и закрытия по уходу курсора; язычок и Ctrl+B, пункт в палитре.
- Полная анимация: общее модальное предупреждение для настроек и палитры, отмена оставляет reduced; i18n ru/en/zh. Если Windows просит reduced, «Полная» больше не disabled: модалка объясняет override, подтверждение сохраняет `motionOverride`, «Сниженная» сбрасывает.
- Заставка: full — Skip только после анимации (ready 2.85 с), авто-закрытие 4.2 с; reduced — 0.6/2.4 с; Skip ярче и не закрывает по клику на фон.
- Исправлена атомарность `config.yaml` на Windows: убран разрыв между unlink и rename, из-за которого при принудительном выходе конфиг мог исчезнуть.
- Сайт: две карточки (сдвиг сайдбара, предохранитель анимации) и FAQ; сетка 3×3 сбалансирована.
- Деплой: выбрана Oracle Always Free ARM, добавлен `deploy/free/README.md` с шагами, ограничениями и переездом на платный VPS. Это план, не живой сервер.
- UI-тест: transition 0.42s, margin 0 → 9.2px (90 мс) → 238 → 0, handle x=238, warning cancel/confirm, палитра show/hide (238/0), 0 ошибок; скриншоты 244–246, 245b.
- Intro: Skip скрыт на 0.8 с, ready 2.98 с, авто-закрытие ~5.0 с; reduced — 0.6/2.4 с. Эмуляция prefers-reduced-motion: Full доступна, модалка, cancel=reduced, confirm=full + `motionOverride:true`; Reduced сбрасывает override, повторная Full снова показывает модалку, 0 ошибок; скриншоты 252–255.
- Ctrl+B сворачивает и закреплённую панель (переводит в автоскрытие); финальный typecheck node/web 0, build 0.
- Аккаунт вынесен из рабочего списка в отдельную карточку внизу сайдбара;
  активное состояние, переход и сжатие до аватара в рельсе проверены.
- 10 пресетов оформления, включая переливающиеся Aurora и Holo; исправлена
  валидация конфига, из-за которой новые пресеты сбрасывались после перезапуска.
- Круговой HSV-пикер для solid/gradient: кольцо, SV-квадрат, яркость, HEX,
  образцы; Применить/Отмена проверены.
- Кастомное меню трея вместо нативного: live-статусы, тумблеры, Start/Stop all,
  Show window, Quit; иконка трея и уведомлений тонируется акцентом.
- Производительность: lazy-маршруты, ambient 30 fps и пауза при blur/hidden,
  настройки слушают config:updated.
- Финальный typecheck node/web 0, build 0; скриншоты sidebar-account-home/active/rail,
  color-picker, tray-menu-holo.
- Создана [[09 Current Handoff]] с состоянием дерева, проверками и ловушками;
  HANDOFF/ROADMAP/MOC обновлены.

## 2026-12-01 — история диагностики, гайд и handoff

- История диагностики: до 20 локальных отчётов, метаданные в списке, полный
  отчёт по ID, подтверждённая очистка; бесплатно, не Pro.
- Новый гайд `guides/diagnostics.html`; хаб на пять инструкций, лендинг и FAQ
  обновлены, `sitemap.xml` — 9 URL. JSON-LD, ссылки и mobile/desktop проверены.
- Typecheck node/web — 0; production build прошёл; E2E подтвердил запись,
  открытие, подсветку, очистку и тост; ошибок в консоли нет.
- Коммиты `d35be17` (история + гайд) и `b94d3a9` (handoff), отправлены в
  `origin/master`.
- Следующий запрос: новый U/wordmark и магазин ключей (закрыто).
- Установщик/portable после истории диагностики ещё не пересобраны.

## 2026-12-02 — Pro checkout, аккаунты и упаковка

- Витрина `site/buy.html|js|css`: 20 SKU (30/90/365/3650 дней × 1–5
  устройств), цена и номер заказа синхронизированы с URL, согласие
  обязательно; без `apiUrl`/`telegramSupport` оплата честно недоступна.
- API: `POST /api/orders`, `GET /api/account/licenses`,
  `POST …/claim`, `GET …/:id`, удаление/блокировка слотов; админка
  `GET /api/admin/orders`, `PATCH …/status`, `POST …/issue`, аудит.
  Ручная выдача ключа после подтверждённой оплаты; на клиенте ключей нет.
- Кабинет: вкладки Вход/Профиль/Лицензии/Устройства/Безопасность/Приватность;
  исправлена гонка GET/claim, блокировка устройства даёт `403 DEVICE_BLOCKED`.
- **Упаковка**: собранный exe падал с `Cannot find module 'ms'`;
  electron-builder потерял транзитивный `ms` при pnpm. Добавлена прямая
  зависимость, `app.asar` проверен, NSIS/portable пересобраны.
- На этой машине winCodeSign не распаковывается из-за symlink-прав; локально
  использован `--dir` + `rcedit` + `--prepackaged`. Обычный CI-путь —
  `pnpm build:win`.
- Артефакты: NSIS 87 245 367 Б (`50724175…b5b4d`), portable 79 434 671 Б
  (`769cb5d0…56521`); unsigned, `requireAdministrator`, не опубликованы.
- Проверки: typecheck node/web 0, license 15/15, server 79 PASS, build 0.
  Запуск собранного exe до манифеста — диалог прав, без JS-ошибки.

## 2026-12-03 — Android 0.1, Telegram продавца

- Добавлен `android/`: Kotlin 2.0.21 + Compose, minSdk 26, target 35,
  Gradle 8.9 wrapper, OkHttp/kotlinx.serialization, Unbounded (OFL).
- Экраны: вход/регистрация, лицензии и слоты, активация ключа, отключение и
  блокировка устройств, аккаунт, «О приложении». Токен — в
  `EncryptedSharedPreferences`, полный ключ не сохраняется, backup выключен.
- Ник продавца `@EbbAniYLeim` зафиксирован в `site/config.js`,
  `deploy/.env.example`, `server/.env.example` и Android.
- Debug APK 18 667 437 Б (`5f7c822a…0ce6`), release 1 865 784 Б
  (`d7ec9171…6e0a`) — **unsigned**, не устанавливается.
- Debug/release собираются; lint 0 errors / 7 warnings. На устройстве не
  запускались: adb не видит ни телефона, ни эмулятора. Release без keystore
  не публиковать.
- Android — не VPN: WARP/Zapret/VpnService остаются следующей задачей.
- Знак Mesh 04 синхронизирован: узлы Android-иконки возвращены на вершины,
   плитка стала лаймовой; убраны старые `U` из `site/buy.html`, админки и
   серверного favicon; Windows .png/.ico пересобраны.

## Открытые хвосты

- Нет e-mail verification/password reset.
- Нет оплаты, магазина ключей и админ-UI выдачи.
- Юридические реквизиты — плейсхолдеры.
- Установщик unsigned.
- Docker-стек не проверен вживую (Docker отсутствует в этой среде).
- Oracle-инстанс ещё не создан; публичные ссылки на релиз не работают без авторизации GitHub.

## Связанное

- [[09 Current Handoff]] — точка входа для следующего чата.
- [[07 Roadmap and Backlog]]
- [[05 Deployment]]
