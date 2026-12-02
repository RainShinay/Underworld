---
tags: [underworld, handoff, next-session]
updated: 2026-12-02
---

# Передача в новый чат

> Это краткая точка входа. Полный контекст и решения — в `docs/HANDOFF.md`;
> хронология — в [[08 Session Log]]; UI — в [[02 Desktop UX]].

## Где сейчас работа

- Репозиторий: `D:\Underworld`, ветка `master`; Android 0.1 и ручной
  checkout Pro, аккаунты, лицензии, админ-заказы. Android-клиент — `android/`.
  Debug APK собран, release unsigned, на реальном устройстве не запускался.
- `out/` и `dist/` пересобраны 2026-12-02. Установщик и portable содержат
  актуальный код, но **не опубликованы**: нет домена/VPS, в `site/config.js`
  задан Telegram, но `apiUrl`/`downloadUrl` пусты; самозанятость и эквайринг
не оформлены, код-подписи нет.
- Артефакты (unsigned): NSIS 87 245 367 Б, portable 79 434 671 Б; SHA-256 и
  детали — в `docs/HANDOFF.md`. Exe требует администратора.
- Рабочее дерево содержит старые untracked-скриншоты в `screenshots/`.
  Их не коммитить. Не делать `git reset --hard` и не запускать `git clean`.
- Тестовый профиль: `C:\Users\Pusha\AppData\Roaming\underworld-dev\config.yaml`.
  Сейчас: `holo`, `ru-RU`, тип фона `image` без файла (атмосферный),
  `sidebarAutoHide: false`, `neonStyle: line`, статистика включена
  (`cloudApiUrl` пуст — отправка ждёт endpoint). Это тестовые значения, не
  продуктовые дефолты (они в `src/main/utils/template.ts`).
- Dev-приложение и локальный сайт-сервер остановлены. CDP-порт 9340 свободен.

## Android 0.1 (2026-12-03)

- `android/` — Kotlin/Compose-клиент: вход, claim ключа, активация, срок,
  слоты, отключение/блокировка устройств. Это не VPN и не VpnService.
- Debug APK 18 667 437 Б, SHA-256
  `5f7c822ae42c761d85c34b99efdfa8862ee29e931bf5c345487f9d34f7a60ce6`;
  release 1 865 784 Б, **unsigned**, не устанавливается. Копия debug —
  `dist/android/Underworld-0.1.0-debug.apk`.
- Сборка: JDK 21 + SDK 35, `-Punderworld.apiUrl=...`; без URL экран
  «Сервер не настроен». Debug разрешает HTTP только локально, release — HTTPS.
- Проверки: debug/release собираются, lint 0 errors / 7 warnings. На устройстве
  не запускался: adb не видит ни телефона, ни эмулятора.
- Ник продавца `@EbbAniYLeim` записан в сайт, env-примеры и Android.
- Логотип Mesh 04 синхронизирован: лендинг, `buy.html`, админка и favicon
  сервера, Android-лаунчер (лаймовая плитка), Windows .png/.ico.

## Актуальный срез (2026-12-01, вечер)

- **История диагностики** готова, бесплатна и не входит в Pro: каждый прогон
  пишется автоматически, хранится до 20 отчётов, в списке только метаданные,
  полный отчёт открывается по ID; очистка подтверждается и закрывает открытый
  прошлый отчёт. На сервер ничего не уходит. E2E: запись появляется, отчёт
  открывается, активная строка подсвечена, очистка удаляет всё, тост
  «История проверок очищена», ошибок в консоли нет.
- **Сайт**: пятая инструкция `guides/diagnostics.html` (диагностика и история),
  хаб показывает пять гайдов, лендинг — карточку истории и FAQ, `sitemap.xml`
  содержит 9 URL. JSON-LD парсится, локальные ссылки существуют, desktop 1440
  и mobile 390 без горизонтального переполнения, консоль чистая. Сайт не
  задеплоен, canonical/OG всё ещё указывают на `underworld.app`.
- **Проверки**: typecheck node/web — 0 ошибок; production build прошёл;
  E2E через внешний Playwright-core и CDP; панель истории адаптивна на effective
  widths 929/697, плотностях `compact`/`tiny`.
- **Готовый промпт для нового чата** лежит в
  [[10 Handoff Prompt — Brand and Key Shop]] и скопирован в буфер обмена.

## Следующая задача: живой запуск Pro

Бренд и магазин ключей уже сделаны (см. `docs/HANDOFF.md`). Осталось:

1. Оформить НПД/ИП и эквайринг; заполнить оператора в `privacy.html`/`terms.html`.
2. Поднять API+SQLite на российском VPS, заполнить `deploy/.env`, выпустить
   `UW2`-ключ и проверить активацию/слоты/блокировку на живом стенде.
3. Заполнить `site/config.js`: `apiUrl`, `downloadUrl`,
   `portableUrl`, `sha256`; выложить сайт и артефакты.
4. Пересобрать CI-установщик с `UNDERWORLD_API_URL`, обновить SHA-256 и
   проверить на чистой Windows VM (установка, UAC, активация, обновление, удаление).
5. Подписать установщик или явно оставить предупреждение SmartScreen.
6. Android 0.1: прогнать на устройстве/эмуляторе; решить, нужен ли
   VpnService/WARP. Без API и release-подписи APK не публиковать.

Не включать оплату, пока нет подтверждённой выдачи и оферты; не выдавать ключи
на клиенте и не показывать ложный успех.

## Сетевые инструменты и регион WARP (2026-12-01)

- **Скорость** — `net:speed`: 5 МБ с `speed.cloudflare.com`, Мбит/с, объём и
  время; **локальная сеть** — `net:interfaces`: IPv4/IPv6/MAC, без `fe80:` и
  псевдоадаптеров; список копируется одной кнопкой. Обе функции бесплатны.
- **Регион без WARP+** — один селектор страны и «Применить и проверить»:
  `mode:cfon` + `country`, затем сравнение фактического `loc` с выбранным.
  Direct страну не выбирает; это ограничение Cloudflare.
- Проверено CDP: 6 карточек, 2 адаптера, скорость 12–28 Мбит/с, 0 ошибок;
  `app.asar` отдельно запущен и проверен. Psiphon-туннель в этой сети не
  поднялся — успешный выбор страны не подтверждён.
- Упаковка: `app.asar` 5,1 МБ (было 157,3), NSIS 87,0 МБ (было 192,2).

## Свой фон (2026-12-01)

- Тип фона `image` = свой файл: картинка, GIF или видео из системного
  проводника; ручного ввода пути больше нет.
- Файлы отдаются по схеме `uw-media:` (`src/main/core/media-protocol.ts`):
  белый список путей из конфига, Range-ответы (206 + `Content-Range`) — без них
  MP4 не открывался (`DEMUXER_ERROR_COULD_NOT_OPEN`); чужие пути получают 403.
- Выбор файла: `dialog.showOpenDialog` в `src/main/core/background-picker.ts`,
  IPC `background:pickFile`; отмена возвращает `null`.
- Настройки → Фон → Цвета: «Выбрать/Заменить файл», «Убрать файл», превью
  текущего файла и сетка недавних (до 8, новые первыми, без дублей),
  «Очистить» историю.
- История хранится в `background.mediaHistory`; при выборе файла пишутся
  `mediaPath`/`mediaKind`, старый `imageUrl` удаляется, при удалении файла
  пустые ключи не остаются в YAML.
- Слой: `.bg-video` для видео, вуаль `.is-media` для читаемости, пауза при
  скрытом окне, откат на `AmbientBackground` для удалённого файла.
- Проверено через CDP: GIF/MP4 как фон, перемотка, история и её очистка,
  «Убрать файл», откат на атмосферный фон, отмена диалога. Выбор файла мышью
  в проводнике не автоматизирован.

## Акцент из фона (2026-12-01)

- Фон `gradient`/`solid` задаёт акцент интерфейса: `src/shared/background-accent.ts`,
  hue сохраняется, насыщенность ≥ 0.85, светлость 0.62–0.78; серый и почти
  чёрный фон акцент не задают — остаётся тема.
- `appearance-store` ставит инлайновые `--accent*` на `<html>` +
  `data-accent-source="background"`; атмосферный фон или картинка снимают их.
- Main: `getCurrentAccent()`, `currentPalette()` трея; трей пересобирается и на
  `background` в `app:patchConfig`.
- UI: плашка «Акцент берётся из фона», приглушённые образцы пресетов, строка
  «Акцент интерфейса» с HEX в «Фон → Цвета»; ключи `set.ui.accent*` (ru/en/zh).
- Проверено CDP: `#1e3a8a` → `#4c76f0`; `#ff0000/#00ff00` → `#fa4242`/`#42fa42`;
  animated → holo `#f0abfc`; смена пресета не трогает акцент; ошибок нет.

## Приватность при первом запуске (2026-12-01)

- Вместо галочки в Аккаунте — свой экран после заставки
  (`components/privacy-consent.tsx`, `store/privacy-consent-store.ts`): что
  отправляется, что не уходит никогда, срок хранения, политика;
  «Не разрешать» / «Разрешить статистику»; крестик и Esc = отказ.
- Ответы в конфиге: `telemetryPromptVersion` (отказ/согласие — чтобы не
  спрашивать каждый запуск) и `telemetryConsentVersion`; новая версия
  согласия `2026-11-29` спросит снова.
- `telemetry.ts` хранит согласие и без `cloudApiUrl`: отправка ждёт endpoint,
  экран не упирается в `TELEMETRY_UNAVAILABLE`.
- Аккаунт: «Включить статистику» включает сразу, если версия уже принята, и
  открывает экран после отказа; метка «Согласие …» видна только после согласия.
- Заставка шлёт `uw:intro-done`; App показывает экран после неё. Переводы
  `privacy.*` в ru/en/zh.
- Проверено CDP: отказ и согласие переживают перезапуск, окно не повторяется,
  отключение/включение в Аккаунте, смена версии на `2020-01-01` снова
  показывает экран; ошибок нет.

## Что только что сделано

1. **Аккаунт** больше не категория: убран из `primaryNav`; внизу сайдбара
   отдельная карточка `.sidebar-account` с аватаром, подписью, активным
   состоянием и переходом на `/account`. В рельсе 78 px остаётся аватар.
2. **Трей**: собственный прозрачный popover (`main/core/tray.ts` +
   `renderer/tray.html`), а не нативное меню Windows. ЛКМ/ПКМ открывают его
   над областью уведомлений; три переключателя TG WS/Zapret/WARP, выбор темы
   из 10 пресетов, Start all/Stop all, Show window, Quit; закрытие по blur,
   Escape и повторному клику. Иконка трея и окна тонируются акцентом.
3. **Уведомления**: `buildAccentIcon()` даёт accent-tinted логотип 64 px.
4. **Темы**: 10 пресетов, включая переливающиеся Aurora и Holo; каталог
   `src/shared/theme-presets.ts` используется и renderer, и main.
5. **Пикер**: круговой HSV для solid/gradient — кольцо, SV-квадрат, яркость,
   HEX, 12 образцов; Применить/Отмена.
6. **Производительность**: lazy routes, ambient canvas 30 fps + пауза при
   hidden/blur, настройки слушают `config:updated`.
7. **Единый UI категорий**: WARP, TG WS, Zapret, Hosts, Diagnostics,
   Subscriptions, Pro, Account и Settings переведены на каркас Главной —
   `.page-head` (надзаголовок, стрелка-чип назад, чип состояния), `.page-shell`
   с gap 16, панели `.uw-panel`, акцентная карточка-обзор с метриками и
   действиями. `PageTopBar`/`ActionBar` страницами не используются, белые
   неоновые обводки и `text-white`/`bg-white` из разметки убраны.
8. **Высота страниц**: `.page-stage` в `App.tsx` + `flex:1` и
   `justify-content: safe center` у `.page-shell` — короткие страницы
   (TG WS, WARP, Hosts, Pro) стоят по центру, длинные (Diagnostics, Zapret)
   начинаются сверху и прокручиваются. Settings собраны заново: язык строкой,
   8 разделов сеткой Home-карточек `2/3/4` колонок, панель параметров во всю
   ширину; добавлен раздел «Горячие клавиши».
9. **Действия**: Diagnostics — копирование отчёта в JSON и экспорт логов без
   Pro; Hosts — копирование записей; WARP — копирование endpoint и история
   проверок (время, colo, RTT).
10. **Адаптивный интерфейс**: `zoomFactor` = базовый масштаб × поправка на
   размер окна (0,92–1,14, итог 0,8–1,4), плюс `html[data-density]`
   `large/regular/compact/tiny`. На минимуме 720×520 сайдбар — рельс иконок,
   подзаголовки и описания скрыты, обновление и запуск диагностики стали
   иконками с `title`/`aria-label`; на низкой высоте убираются статус и
   карточка аккаунта. `.page-shell` получил `width:100%`, иначе auto-поля в
   column-flex сжимали страницу до ширины контента на большом окне.

## Проверено

- `tsc` node/web — 0 ошибок. `electron-vite build` — 0.
- Аккаунт: `/account`, active class, автоскрытие, рельс 78 px, финальный build.
- Темы: `holo` переживает перезапуск; старый баг сброса в graphite исправлен
  через `isThemePreset()`.
- Настройки: прямое `app:patchConfig` обновляет поле цвета без перезахода.
- Пикер: Apply пишет HEX, Cancel не пишет.
- Трей: popover собирается из живого состояния, три переключателя и выбор
  темы проверены в живом Electron; Show window фокусирует главное окно.
- UI категорий и центрирование: `tsc` node/web — 0, `electron-vite build` — 0;
  страницы смотрели в живом Electron через CDP (screenshots workspace):
  Settings (8 плиток, панель во всю ширину, «Горячие клавиши»), TG WS и WARP
  по центру окна, Diagnostics с кнопками «Копировать отчёт»/«Логи», Hosts
  с копированием записей, история проверок WARP.
- В этой сессии `pwsh` не стартовал (`spawn UNKNOWN`); git/tsc/build
  запускались через Node `child_process.execFile` из `run_code`.
- Скриншоты: `screenshots/sidebar-account-home.png`,
  `sidebar-account-active.png`, `sidebar-account-rail.png`, `color-picker.png`.
  Адаптив проверен на реальном окне 1600×950, 1100×800 и 720×520:
  `screenshots/adaptive-native-1600.png`, `adaptive-native-1100.png`,
  `adaptive-native-720.png`, `adaptive-native-720diag2.png`.

## Что осталось / следующие шаги

1. Прогнать `tsc` node/web и `electron-vite build`, открыть 9 страниц в Electron
   на 1120 px и сверить с Главной; затем проверить **физический ПКМ** по иконке
   трея в Windows и реальное отображение иконки toast.
2. Решить, коммитить ли текущее дерево; много несвязанных изменений и
   untracked docs/site/server. Не коммитить `.underworld-secrets`.
3. Публичный запуск: e-mail verification/reset, платежи + идемпотентная выдача
   ключей, админ-UI, юридические реквизиты, чистая Windows VM, подпись.
4. Репозиторий/релизы сейчас приватные: download-ссылки на сайте пустые.
5. Oracle Always Free — только план, не живой сервер; Docker в этой среде нет.
6. Производительность: главный renderer chunk ~1,319 kB; можно дробить vendor.

## Команды

```text
cd D:\Underworld
D:/nodejs/node.exe node_modules/typescript/bin/tsc --noEmit -p tsconfig.node.json --composite false
D:/nodejs/node.exe node_modules/typescript/bin/tsc --noEmit -p tsconfig.web.json --composite false
D:/nodejs/node.exe node_modules/electron-vite/bin/electron-vite.js build
```

Запуск для UI-тестов:

```text
taskkill /F /IM electron.exe
D:\Underworld\node_modules\electron\dist\electron.exe . --remote-debugging-port=9222
```

Playwright-хелперы: `C:/Users/Pusha/.deepai-code/scratch/underworld-tools/`;
рабочие скрипты этой сессии — в `.../2026-11-29-find-d-underworld-on-my-03c40c5d/`.

## Важные ловушки

- В renderer есть `localStorage["uw.locale"]`; явный выбор языка важнее
  `config.language`. Если UI не на ru при `language: ru-RU` — это не баг
  конфига, а сохранённый выбор (очистить `uw.locale` для проверки).
- Не возвращать старый whitelist пресетов: только `isThemePreset()`.
- `showMainWindow()` фильтрует окна с `data:` URL и сам tray-popover;
  popover создаётся лениво при первом клике.
- `tray:preview` больше нет: popover открывается кликом по трею или
  dev-хуком; `accent:preview` и `tray:windows` удалены.
- Сохранять CRLF в существующих `.ts/.css/.md`; новые файлы можно LF.
- Не трогать `.claude/`, `.continue/`, `graphify-out/`, `src/graphify-out/`.

## Промпт для нового чата

Скопировать целиком:

```text
Продолжаем проект Underworld (Electron + React). Найди репозиторий от текущей
директории и прочитай Obsidian-заметки 09 Current Handoff, 02 Desktop UX,
08 Session Log, а также HANDOFF.md. Не пересказывай их — проверь текущее
состояние репозитория и продолжай с раздела «Что осталось / следующие шаги».

Не делай git reset --hard, git clean или checkout. Не коммить
.underworld-secrets. Последняя закрытая задача — нативный трей и адаптивный
интерфейс (см. 09 Current Handoff). До неё сделаны аккаунт в нижней кнопке
сайдбара, акцентные уведомления, 10 тем, HSV-пикер, lazy routes и ambient 30 fps.

Перед изменениями проверь typecheck/build и перечитай актуальные файлы; не
возвращай старый whitelist пресетов и не трогай .claude/, .continue/,
graphify-out/, src/graphify-out/. Сохраняй CRLF в существующих файлах.
Следующий приоритет — физическая проверка трея/toast, затем публичный запуск
(почта, оплата, юридические данные, Windows VM, Oracle Free).
```

## Связанное

- [[00 Underworld MOC]]
- [[02 Desktop UX]]
- [[07 Roadmap and Backlog]]
- [[08 Session Log]]
- `docs/HANDOFF.md`