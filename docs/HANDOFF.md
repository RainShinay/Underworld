# Underworld — handoff

Обновлено: 2026-12-01. Это точка входа для следующей сессии: сначала прочитать
этот файл, затем ROADMAP.md. Контекст чата может быть потерян — здесь зафиксированы
решения, файлы и проверки.

## Передача в новый чат — текущее состояние (2026-12-01)

- Репозиторий `D:\Underworld`, ветка `master`, последний коммит
  `d35be17` — локальная история диагностики и пятый SEO-гайд. Типы node/web
  проходят, production-сборка `out/` сделана после появления истории.
- История диагностики готова и проверена вживую: каждый прогон пишется
  автоматически, до 20 записей, в списке только метаданные, полный отчёт
  открывается по ID; очистка подтверждается и закрывает открытый прошлый отчёт;
  на сервер ничего не уходит. E2E: строка появляется после прогона, открывается
  «Снимок проверки», активная строка подсвечена, очистка удаляет всё, тост
  «История проверок очищена», ошибок в консоли нет. Лимит 20 бесплатный, это не
  Pro-функция; Pro остаётся экспорт отчёта в JSON.
- Панель адаптивна: проверены effective widths 929 и 697, плотности
  `compact`/`tiny`, горизонтального скролла нет. После финальной очистки
  dev-история пуста.
- Сайт: добавлен гайд `site/guides/diagnostics.html`, хаб теперь показывает
  пять инструкций, лендинг — карточку истории и FAQ, `sitemap.xml` — 9 URL.
  JSON-LD всех страниц парсится, локальные ссылки существуют, desktop 1440 и
  mobile 390 не имеют горизонтального переполнения, консоль чистая. Сайт
  по-прежнему не задеплоен; canonical/OG указывают на `underworld.app`.
- Установщик и портативный архив **устарели**: они собраны до истории
  диагностики (NSIS 87 099 970 байт, portable 79 228 489, `app.asar`
  5 284 143). Перед релизом пересобрать из свежего `dist-snap/win-unpacked`,
  пропатчить `rcedit`, затем `electron-builder --prepackaged ... --win nsis 7z`.
  Установщик не подписан; чистая VM и UAC не проверены.
- Следующая крупная работа — **новый запрос пользователя, ещё не начатый**:
  1. привести надпись `UNDERWORLD` к общей цветовой гамме и нарисовать новое
     лого `U`, которое сочетается с интерфейсом, сайтом, favicon, треем,
     установщиком и сплэшем;
  2. сделать на сайте систему создания и покупки ключей (магазин, оплата,
     серверная выдача, доставка, активация).
- Что смотреть по бренду: `src/renderer/src/components/logo.tsx` (SVG U,
  сейчас штрих жёстко `stroke="white"`), `app-sidebar.tsx` (`sidebar-brand`),
  `intro-splash.tsx`, стили `.sidebar-brand`/`.sb-logo` в `main.css`,
  inline-SVG U в шапках/футерах сайта, `site/assets/favicon.svg` и исходники
  Windows-иконки/NSIS. Текущий скриншот пользователя: фиолетовая скруглённая
  плашка, серый U, разноцветный `UNDERWORLD`, серый `NETWORK CONTROL`;
  цель — одна палитра и читаемость на всех фонах, а не ещё один независимый
  градиент. Учесть темы, `aurora`/`holo`, reduced motion, tiny-режим и
  масштабирование.
- Что уже есть для ключей: в приложении есть `license:status`,
  `license:activate`, `license:deactivate` и офлайн-ключ; серверная часть
  умеет аккаунты, сессии, телеметрию, админ-статистику и выдачу лицензий.
  На сайте `site/config.js` содержит пустой `purchaseUrl`; `site/README.md`
  прямо запрещает включать оплату, пока нет реального провайдера и выдачи.
  Не подделывать оплату и не выдавать «ключи» на клиенте.
- Открытые решения по магазину: платёжный провайдер и валюта; хостинг/БД;
  формат и криптостойкость ключа; хранение хеша, а не ключа; идемпотентный
  webhook с подписью; e-mail доставки; лимит активаций, срок и перенос;
  возвраты/chargeback; админ-доступ и аудит; rate limit и защита от перебора;
  интеграция с существующей офлайн-проверкой подписи. Сначала зафиксировать
  эти решения, потом схема и код.
- Известные ограничения: физический ПКМ по трею и закрытие overflow-панели
  Windows не проверены; тёмная тема и иконки трея глазами не сверялись;
  e-mail verification/reset, реальные платежи и юридические реквизиты не
  сделаны; домен не подтверждён. Не коммитить `screenshots/`, `dist/`,
  `.underworld-secrets`, `.claude/`, `.continue/`, `graphify-out/`,
  `shots/`.
- Полезные проверки: `pnpm typecheck` (node + web), `electron-vite build`,
  E2E через внешний Playwright-core и CDP-порт 9340. Для Electron не
  использовать путь установки npm — в этой среде `npm` может отсутствовать;
  `tsc` запускается напрямую с `ELECTRON_RUN_AS_NODE=1`.

## Передача в новый чат — архив (2026-12-01, до истории диагностики)

- Краткая карта для продолжения: `docs/obsidian/Underworld/09 Current Handoff.md`.
- Репозиторий: `D:\Underworld`, ветка `master`. Коммиты: `f17fbbb` — единый
  каркас страниц и Settings, `25b9866` — свой фон из проводника, `7206089`
  — акцент из фона, `36826c6` — приватность при первом запуске.
- Сборка `out/` актуальна, `tsc` для node и web проходит без ошибок.
- Тестовый конфиг: `C:\Users\Pusha\AppData\Roaming\underworld-dev\config.yaml`;
  сейчас `ru-RU`, holo, свой видеофон из `C:\Users\Pusha\Downloads`,
  статистика включена (`cloudApiUrl` пуст, отправка ждёт endpoint).
- Последняя задача: снимки настроек (настройки → Данные → Снимки), гайд по ним
  и обновление сайта/документации. До неё: нативный трей, адаптивный интерфейс
  под размер окна, обновление статусов и массовый запуск/остановка на Главной,
  SEO-гайды, план Pro-функций и пересборка установщика 87 МБ. Детали — в
  разделах «Снимки настроек», «Нативный трей, адаптивный UI и Главная» и
  «Сайт и подписка» ниже. Ранее: сетевые инструменты и регион WARP, приватность
  при первом запуске, акцент из фона, свой фон из проводника.
- Проверено вживую в Electron (CDP, `--remote-debugging-port=9333`): GIF и MP4 как
  фон, перемотка видео (сервер отвечает 206 + `Content-Range`), история и её
  очистка, «Убрать файл», откат на атмосферный фон при удалённом файле, отмена
  системного диалога (`{ok:true,value:null}`). Сам выбор файла мышью в проводнике
  не прокликан: нативный диалог из CDP не автоматизируется.
- Акцент из фона проверен вживую: solid `#1e3a8a` → `#4c76f0`, градиент
  `#ff0000/#00ff00` → `#fa4242`/`#42fa42`; переключение на атмосферный фон снимает
  override (holo `#f0abfc`); смена пресета на Nord оставляет акцент фона; после
  перезагрузки акцент сохраняется; ошибок в консоли нет. Иконка трея и уведомлений
  берут цвет из того же helper, но глазами не сверялись.
- Приватность проверена вживую: экран появляется после заставки на чистом
  конфиге, отказ (`telemetryPromptVersion`) не повторяется после перезагрузки
  и перезапуска, включение из Аккаунта после отказа открывает тот же экран,
  согласие сохраняется после перезапуска, отключение и повторное включение
  проходят без окна; подмена версии на `2020-01-01` снова показывает экран.
  Ошибок в консоли нет.
- Следующие шаги: физический ПКМ по трею и закрытие вместе с overflow-панелью
  Windows (CDP этого не проверяет), установка нового NSIS на чистую VM,
  подтверждение домена и деплой сайта, затем 2–3 платные функции из
  `docs/SUBSCRIPTION.md`; e-mail verification/reset, оплата и выдача ключей;
  юридические реквизиты; Oracle Free + VPS.

## Снимки настроек (2026-12-01)

- **Ядро.** `src/main/core/config-snapshots.ts`: до 10 записей в
  `data/config-snapshots.json`, причины `manual`, `before-import`, `before-bulk`,
  `before-restore`; атомарная запись через `.tmp` + `rename`, очередь записи и
  валидация. Метаданные (дата, причина, версия, тема, язык, включённые сервисы)
  отдаются в UI, полный конфиг остаётся на диске.
- **Восстановление.** `restoreConfigSnapshot` сначала создаёт снимок
  `before-restore`, затем `replaceAppConfig` заменяет конфиг целиком (не merge),
  перепроверяет тему/пресет/анимацию и рассылает `config:updated`. Возвращает
  `needsRelaunch`; сервисы не перезапускаются, UI предлагает «Перезапустить».
  `app:relaunch` теперь делает `app.relaunch()` + `app.quit()`, чтобы сработал
  `before-quit` и остановились дочерние процессы.
- **Автоснимки.** `export-import.ts` создаёт `before-import` после валидации и
  до `patchAppConfig`; `home.tsx` — `before-bulk` перед массовым действием.
  Ошибка снимка не блокирует импорт/запуск.
- **UI.** `settings.tsx`, категория «Данные» → вкладка «Снимки»: список, ручное
  создание, восстановление и удаление с подтверждением в строке, пустое
  состояние и «Загружаем снимки…». Новые ключи в ru/en/zh, стили `.snapshot-*`
  в `main.css`.
- **Проверено вживую (CDP 9340):** создание через UI, список без `config` и
  секретов, смена `uiScale` на 0.93 → восстановление через кнопку UI вернуло
  1 и `needsRelaunch:true`, появился снимок `before-restore`, тост предложил
  «Перезапустить»; затем все тестовые снимки удалены и вернулось пустое
  состояние. Автоснимок `before-bulk` проверен реальным нажатием массовой
  кнопки: два снимка, ошибка Zapret не заблокировала действие; после теста
  снимки удалены, TG WS и WARP остановлены. Горизонтального overflow нет на
  1440/1350/1000/938/844/720/675 px, ошибок консоли 0.
- **Решение:** базовые снимки бесплатны; это страховка, а не Pro. В
  `SUBSCRIPTION.md` и на сайте зафиксировано, что Pro — отдельная расширенная
  история/сравнение, а не отбор уже доступного лимита.

## Нативный трей, адаптивный UI и Главная (2026-12-01)

- **Трей снова нативный.** `src/main/core/tray.ts` собирает
  `Menu.buildFromTemplate` и ставит его через `tray.setContextMenu`: ПКМ
  открывает системное меню Windows, а не окно приложения. В меню живое
  состояние TG WS / Zapret / WARP, переключатели, Start all/Stop all, Show
  window и Quit; `updateTrayMenu()` вызывают `tgws.ts`, `zapret.ts`,
  `warp.ts` и `utils/ipc.ts`. Кастомный `tray-menu.ts` удалён.
  Не проверено физическим ПКМ: меню и его закрытие вместе с overflow-панелью
  Windows автоматизировать через CDP нельзя.
- **Масштаб и плотность.** `src/main/utils/ui-scale.ts` умножает базовый
  масштаб из настроек на поправку 0,92–1,14 и вызывает
  `webContents.setZoomFactor(base * autoFit)`; пересчёт с debounce 110 мс.
  `src/renderer/src/lib/adaptive-layout.ts` по пост-zoom viewport выбирает
  `tiny` (<820 px ширины или <560 высоты), `compact` (<1220/<740),
  `large` (>=1420 и >=840) или `regular`. На `tiny` сайдбар — рельс
  иконок, текст и второстепенные блоки скрыты, действия остаются иконками
  с title/aria. Минимум окна 720×520, при старте окно разворачивается.
- **Главная.** Кнопка обновления делает `Promise.allSettled` по
  `tgwsStatus/zapretStatus/warpStatus/binariesStatus` без перезагрузки
  страницы и сохраняет позицию прокрутки. Массовая кнопка запускает все
  неактивные сервисы, а если запущены все — останавливает; частичные ошибки
  перечисляются по именам. Переводы `home.startAll/startRest/stopAll/
  bulkDone/bulkFailed/refreshed/refreshFailed` в ru/en/zh.
- Проверено: `pnpm typecheck` и production build без ошибок; все 10 маршрутов
  отрисовываются, консоль чистая, горизонтального переполнения нет; на
  `tiny` 675×488 кнопки 34×35 px, `.app-main` скроллится; soft refresh
  сохранил `scrollTop ≈ 180`; английские подписи проверены, локаль возвращена
  на русскую.
- **Упаковка.** Текущий `dist/Underworld_x64.exe` — 87 099 970 байт
  (SHA256 `3CDBBAC7B754FDCC32197B4EAA7B60363F659B688C7335B92944A6BAD9AA06DA`),
  `dist/Underworld_x64-portable.7z` — 79 228 489 байт
  (SHA256 `DA61CE9FA2CE1AF4D3CAC912368173C1228164627071CDA93304FBAFDA20E8EF`);
  `app.asar` 5 284 143 байт
  (SHA256 `FD0022F751F681A1D7C967078B4FA0DF9DCB4B70A0FEB0C3C404081DE028D43D`). Оба артефакта собраны из одной пропатченной
  папки; проверено извлечением: внутри одинаковый `app.asar` и
  `Underworld.exe` с иконкой, ProductName/FileDescription, версией 1.0.0.
  Установщик и портативный архив **не подписаны**; установка на живую
  Windows не проверялась (нужен UAC/чистая VM). `app.asar` из свежей
  упаковки запущен через `electron.exe`: все 10 маршрутов, снимок
  create/list/delete, `tiny` 675 px без overflow, `app:version` 1.0.0,
  ошибок консоли 0. В `dist/win-unpacked` остался залоченный
  `default_app.asar` от старой сборки — на артефакты не влияет.

## Сайт и подписка (2026-12-01)

- `site/guides/` — хаб и четыре статьи (WARP, Zapret, Telegram WS, снимки
  настроек) с общим `guide.css`, Article/FAQ/Breadcrumb/ItemList JSON-LD,
  canonical и перекрёстными ссылками. `site/sitemap.xml` — 8 URL; `robots.txt`
  разрешает обход и указывает sitemap.
- Canonical и `og:url` на лендинге, privacy и terms статические
  (`https://underworld.app/...`), а `app.js` строит canonical из текущего
  pathname и обновляет `og:url`; при смене домена нужно заменить
  `siteUrl` и статические меты.
- `docs/SUBSCRIPTION.md` — продуктовый меморандум: текущие Pro-функции
  (WARP auto endpoint и экспорт диагностики JSON) слишком тонкие для
  автосписаний; снимки настроек уже бесплатны, дальше профили сценариев,
  история/сравнение диагностики, расширенная история снимков и sync/team.
  Базовые подключение, WARP, Zapret, hosts, диагностика и снимки бесплатны.
- На лендинге карточка «Снимки настроек» в возможностях, упоминание в
  бесплатном тарифе и FAQ; блок «Что дальше в Pro» больше не обещает снимки
  как платную функцию. Цены 299/2490/5990 ₽ провизорные, оплата не подключена.
- Проверено: 8 страниц на 1440 и 390 px, без горизонтального overflow,
  ошибок консоли и JSON-LD; у каждой страницы один canonical; внутренние
  ссылки отвечают 200. Сайт локально отдаётся Python на 127.0.0.1:4173,
  но никуда не задеплоен; домен не подтверждён.

## Сетевые инструменты и регион WARP (2026-12-01)

- **Скорость канала** (`net-tools.ts`): скачивание 5 000 000 байт с
  `https://speed.cloudflare.com/__down?bytes=5000000`, таймаут 30 с, результат —
  Мбит/с, объём и время. IPC `net:speed`, бесплатно, без Pro.
- **Локальная сеть** (`net:interfaces`): IPv4/IPv6, MAC и имя адаптера через
  `os.networkInterfaces()`; внутренние, `fe80:`, Teredo/ISATAP и pseudo-интерфейсы
  скрыты. Данные не покидают машину. Кнопка «Копировать» собирает строки
  `Адаптер (IPv4): адрес · MAC`; проверено чтением буфера, ошибок 0.
- UI: шесть карточек в `components/net-tools.tsx`; карточка скорости компактная
  (`align-self:start`), IPv6 переносится, чтобы не растягивать сетку.
- **Регион без WARP+**: в `pages/warp.tsx` остался один селектор страны (пусто =
  Auto) и кнопка «Применить и проверить». Она сохраняет `mode:cfon`,
  `country`, `endpoint`, перезапускает туннель и сравнивает `loc` из
  `cloudflare.com/cdn-cgi/trace` с выбранной страной; при несовпадении —
  предупреждение, а не «успех». В Direct страну выбрать нельзя — это ограничение
  Cloudflare, а не приложения.
- Проверено CDP: 6 карточек, 2 активных адаптера (Ethernet IPv4/IPv6), замер
  скорости 12–28 Мбит/с, ошибок консоли 0; собранный `app.asar` запущен и
  проверен отдельно — те же 6 карточек и рабочий замер. Реальный выбор страны
  через Psiphon в этой сети не проверен: туннель не поднимается, поэтому
  успешный `loc` не подтверждён и не имитируется.

## Свой фон (2026-12-01)

- Тип фона `image` теперь означает «свой файл»: картинка, GIF или видео.
  - `src/main/core/media-protocol.ts` — привилегированная схема `uw-media:`
    (`standard`, `secure`, `supportFetchAPI`, `stream`, `bypassCSP`), белый список
    путей из `background.mediaPath`/`mediaHistory`, ответы с `Accept-Ranges`,
    `Content-Range` и потоком из `createReadStream` (без Range Chromium не открывал
    MP4: `DEMUXER_ERROR_COULD_NOT_OPEN`).
  - `src/main/core/background-picker.ts` — `dialog.showOpenDialog` с фильтрами
    (медиа/картинки/видео/все файлы), проверка расширения и файла, добавление в
    белый список; IPC `background:pickFile`.
  - `src/renderer/src/utils/media.ts` — путь → URL схемы, тип по расширению, имя файла.
  - `src/renderer/src/components/background-layer.tsx` — картинка/GIF через CSS,
    видео через `<video autoPlay muted loop playsInline>` (пауза при скрытом окне),
    проверка доступности файла и откат на `AmbientBackground`.
  - `src/renderer/src/pages/settings.tsx` — `BackgroundMediaPicker`: «Выбрать/Заменить
    файл», «Убрать файл», превью текущего файла, сетка недавних (до 8, новые первыми,
    без дублей), удаление одного и очистка истории.
  - Конфиг: в `patchAppConfig` при появлении `mediaPath` удаляется старый `imageUrl`,
    при удалении файла — `mediaPath`/`mediaKind`, чтобы в YAML не оставались `null`.
  - Обои с файлом получают класс `.is-media` и лёгкую вуаль `.bg-layer.is-media::after`
    (0.46 → 0.28 → 0.44), иначе текст на светлых кадрах не читался.
- Переводы: `dialog.*` в main (ru/en/zh) и `set.ui.media*` в renderer (ru/en/zh).

## Акцент из фона (2026-12-01)

- Если фон — `gradient` или `solid`, пресет темы больше не задаёт акцент: цвет
  выводится из самого фона. Иначе зелёный Graphite спорил с синим градиентом,
  который выбрал пользователь.
- `src/shared/background-accent.ts` — `accentForBackground(bg)`:
  - `solid` → `bg.color`; `gradient` → `gradientFrom` (основной) и `gradientTo`
    (второй акцент); если второго цвета нет — hue сдвигается на 32–38°;
  - hue сохраняется, насыщенность поднимается до ≥ 0.85, светлость зажимается
    в 0.62–0.78: тёмный фон иначе дал бы невидимый акцент, пастельный — бледный;
  - `strong` — светлее на 0.13, `contrast` — тёмный или белый текст по яркости;
  - `null` для картинки, атмосферного фона, серых и почти чёрных цветов: hue у
    них нет, акцент остаётся темой. Это осознанное ограничение, оно описано
    в подсказке в настройках.
- Renderer: `appearance-store.ts` ставит инлайновые `--accent`, `--accent-2`,
  `--accent-strong`, `--accent-contrast` на `<html>` и
  `data-accent-source="background"`; смена фона на атмосферный или картинку
  снимает переменные и атрибут, и снова работает CSS-пресет.
  `--accent-soft/line/glow` считаются из `--accent`, поэтому подложки, обводки
  и свечение подхватывают цвет сами.
- Main: `getCurrentAccent()` (иконка уведомлений) и `currentPalette()` в
  `tray.ts` (иконка трея) используют тот же helper; `app:patchConfig`
  пересобирает трей и при изменении `background`, а не только языка и темы.
- Settings → Оформление → Пресет темы: плашка «Акцент берётся из фона», образцы
  пресетов приглушены (`.accent-lock`,
  `:root[data-accent-source="background"]`), пресет по-прежнему меняет
  поверхности и текст. Фон → Цвета показывает строку «Акцент интерфейса»
  с итоговым HEX.
- Переводы: `set.ui.accent*` в ru/en/zh.
- Проверено через CDP: solid `#1e3a8a` → `#4c76f0`, градиент `#ff0000/#00ff00`
  → `#fa4242`/`#42fa42`; переключение на animated снимает override (holo
  `#f0abfc`); смена темы на Nord оставляет акцент фона; перезагрузка сохраняет
  акцент; ошибок в консоли нет.

## Приватность при первом запуске (2026-12-01)

- Раньше согласие собиралось галочкой в Аккаунте: нативный чекбокс Windows
  выглядел системным требованием и терялся в карточке. Теперь при первом
  запуске после заставки открывается свой экран
  (`components/privacy-consent.tsx`, `store/privacy-consent-store.ts`): что
  отправляется (версия, ОС, язык, экран, код ошибки), что не уходит никогда
  (почта, пароли, ключи, конфиги, hosts, пути к файлам), срок хранения и ссылка
  на политику; кнопки «Не разрешать» / «Разрешить статистику», крестик и Esc =
  отказ, фокус по умолчанию на отказе, системное кольцо фокуса заменено акцентом.
- Ответ хранится в конфиге: `telemetryPromptVersion` (новая версия экрана
  спросит снова) и `telemetryConsentVersion` (само согласие). Отказ тоже
  пишется, поэтому окно не всплывает каждый запуск.
  `TELEMETRY_CONSENT_VERSION = 2026-11-29`.
- `src/main/core/telemetry.ts`: согласие сохраняется и без `cloudApiUrl` — иначе
  в сборке по умолчанию «Разрешить» упиралось бы в `TELEMETRY_UNAVAILABLE`;
  отправка просто ждёт endpoint. `getTelemetryStatus()` отдаёт `promptVersion`.
- Аккаунт: чекбокса больше нет; «Включить статистику» при уже принятой версии
  включает сразу, после отказа — открывает тот же экран. Состояние сервера
  показывается строкой «События не отправляются, пока не появится endpoint»,
  метка «Согласие …» видна только после согласия.
- Заставка сообщает о завершении событием `uw:intro-done`; App показывает экран
  после неё (и сразу, если заставка уже была в сессии), с таймером-страховкой.
- Переводы: `privacy.*`, `account.telemetryEnableHint`/`account.telemetryNotSent`
  в ru/en/zh; удалены `account.consentLabel`, `account.consentRequired`,
  `account.telemetryUnavailable`.
- Проверено через CDP: первый запуск — экран после заставки; отказ
  (`enabled false`, prompt `2026-11-29`) не повторяется; включение из Аккаунта
  после отказа открывает экран; согласие (`enabled true`, consent/prompt,
  installId) переживает перезапуск; повторный запуск — окна нет; отключение
  оставляет согласие, включение обратно проходит без окна; версия `2020-01-01`
  снова вызывает экран; ошибок в консоли нет.

## Что уже сделано (UI v2)

- **Сайдбар** (src/renderer/src/components/app-sidebar.tsx):
  - единый glass/accent-стиль, логотип-плитка, иконки в плитках;
  - закрепление/автоскрытие кнопкой в шапке панели;
  - при автоскрытии панель плавно уезжает влево (420 мс), остаётся язычок;
  - язычок открывает/закрывает панель, Ctrl+B дублирует; при открытии контент
    сдвигается вправо на ширину панели, при закрытии возвращается в центр;
    scrim и закрытие по уходу курсора убраны, Escape/переход закрывают;
  - состояние хранится в конфиге: sidebarAutoHide (default false);
  - аккаунт вынесен из рабочего списка в отдельную карточку-кнопку внизу
    (над статусом ядра и настройками), в иконочном рельсе остаётся аватар;
  - на ширине ≤680 px панель снова оверлей, контент не сдвигается.
- **Анимация**: полная включается только через общее предупреждение
  (components/motion-warning.tsx, store/motion-warning-store.ts). Настройки и
  палитра вызывают requestMotionLevel(); отмена оставляет reduced. CSS модалки —
  .uw-modal-*.
  - если Windows просит reduced, кнопка «Полная» не заблокирована: модалка
    объясняет override, подтверждение пишет motionOverride:true в конфиг,
    «Сниженная» сбрасывает его; после перезапуска выбор сохраняется;
- **Заставка** (components/intro-splash.tsx): full — ready 2.85 с (после
  анимации), авто-закрытие 4.2 с; reduced — 0.6/2.4 с; Skip появляется только
  после ready, оверлей по клику не закрывается.
- **Фон** (src/renderer/src/components/ambient-background.tsx):
  - добавлен крупный wireframe-полиэдр (икосаэдр) справа от центра, кольца,
    ядро и плавающие осколки; фокус взгляда на фоне, не поверх текста;
  - рисуется в canvas вместе с орбитами; учитывает reduced-motion и
    backgroundAnimated:false (замирает);
  - при необходимости двигать drawFocus(): cx=0.745, cy=0.5, scale=min*0.29.
- **Темы и цвет** (main.css, shared/theme-presets.ts, appearance-store.ts):
  - 10 пресетов: graphite, nord, ember, violet, ocean, sakura, solar, cyber,
    aurora (голубой→фиолетовый) и holo (розовый→жёлтый→циан), два последних
    переливаются; каталог общий с main для трея и иконки уведомлений;
  - валидация конфига использует isThemePreset(), поэтому новые пресеты не
    сбрасываются в graphite после перезапуска;
  - настройки → Фон: для gradient/solid открывается круговой HSV-пикер
    (components/color-wheel-picker.tsx): кольцо оттенка, SV-квадрат, яркость,
    HEX, 12 образцов; цвет применяется только по «Применить».
- **Неон** (main.css, appearance-store.ts, settings.tsx):
  - neonStyle: 'off' | 'line' | 'duo' | 'pulse' (default line);
  - переключатель в Настройки → Оформление → Неон, 4 превью;
  - варианты: тонкий контур, двойной градиент с mask, пульсация, выкл.;
  - навигация в line-режиме получает обводку только у активного пункта;
  - для reduced-motion pulse отключается.
- **Единый каркас страниц** (main.css, components/page-header.tsx,
  components/service-overview.tsx, components/collapsible-section.tsx, все pages/*):
  - `.page-head` — тот же заголовок, что у Главной: надзаголовок с линией,
    стрелка-чип назад, крупный h1, подзаголовок и чип состояния справа;
    `PageTopBar`/`ActionBar` страницами больше не используются (файлы пока есть);
  - `.page-shell` = `.dashboard-shell` (1120 px, 58/48/70) и flex-колонка с gap 16,
    поэтому отступы секций задаёт сам каркас, а не `mt-*` в разметке;
  - `.uw-panel`/`.uw-panel-title`/`.uw-panel-head` — панели на `surface-1`,
    как карточки Главной; `.set-cat` — плитки категорий в настройках;
  - `.overview-card` получил перенос строк (`flex-wrap`) и блок `.overview-actions`
    с разделителем; `.overview-note` — приписка под заголовком;
  - неоновые контуры задаёт только `data-neon` (акцент), самостоятельные
    `.neon*` больше нигде не используются; белые `#fff`/`rgba(255,255,255)`
    и `text-white`/`bg-white` со страниц убраны;
  - `App.tsx` оборачивает страницу в `.page-stage` (flex-колонка,
    `min-height:100%`), а `.page-shell` получает `flex:1` и
    `justify-content: safe center`: короткая страница встаёт по центру окна,
    длинная начинается сверху и не обрезается;
  - Settings: язык отдельной строкой, 8 разделов сеткой `2/3/4` колонок
    (`.set-cat` — иконка в плашке, название, число параметров), панель
    параметров во всю ширину под сеткой; раздел «Горячие клавиши» — справка
    по Ctrl K, Ctrl 1…7, ↑↓/Enter и Esc;
  - действия: Diagnostics — «Копировать отчёт» (JSON) и «Логи» (`logs:export`,
    без Pro), Hosts — копирование записей, WARP — копирование endpoint и
    история проверок (время, colo, RTT в сессии).
- **Плотные кнопки**:
  - opaqueButtons: boolean (default false), data-buttons="solid"|"glass";
  - при включении action-кнопки/ghost/select/segmented получают непрозрачную
    подложку; сайдбар и статус-карточки специально оставлены стеклянными,
    чтобы рельс не превращался в набор коробок;
  - активные состояния сохраняют акцент.
- **WARP endpoint/region** (pages/warp.tsx, main/utils/ipc.ts, core/warp.ts,
  renderer/utils/ipc.ts):
  - пресеты anycast-адресов + ручной host:port + «Авто»;
  - режимы direct / gool / cfon; для cfon — подсказка страны (--country);
  - скан эндпоинтов и выбор результата;
  - сохранение в конфиг, «Применить и переподключить»;
  - фактический выход: warp:test → testWarpConnection() (IP, colo, WARP,
    RTT) через SOCKS5; расшифровка кода colo в город;
  - честная подпись: anycast не гарантирует страну, в РФ WARP может быть
    недоступен/ограничен — смотреть фактический colo после подключения.

## Underworld Pro (фундамент готов)

- Офлайн-лицензия Ed25519: UW1.<payload>.<signature>, публичный ключ в
  src/main/core/license.ts, приватный — ВНЕ репозитория:
  C:\Users\Pusha\.underworld-secrets\license-private.pem (не коммитить!).
- Проверка подписи и срока в main; правка config.yaml не даёт Pro.
- config.license: key, plan, email, validUntil, features, activatedAt.
- IPC: license:status / activate / deactivate; warp:autoEndpoint.
- Страница /pro: статус, активация, деактивация, честное «ключи скоро».
- Pro-функции (обе проверяются в main, UI-гейт обходится — backend не даст):
  1) автовыбор самого быстрого WARP endpoint (кнопка «Авто PRO» на WARP,
     requirePro('warp-auto'));
  2) экспорт диагностики в JSON (кнопка «Экспорт отчёта» на Диагностике,
     requirePro('diagnostics-export')). В файл не попадают ключи и конфиг.
- Демо-ключ для теста: C:\Users\Pusha\.underworld-secrets\demo-license.txt
  (email demo@underworld.app, до 2030, features warp-auto и diagnostics-export).
- Скрипт проверки: scratch/underworld-tools/stage-pro.mjs.
- Тесты прошли: FREE → активация → PRO → деактивация → FREE; неверный ключ;
  backend-гейт PRO_REQUIRED; реальный автовыбор endpoint; экспорт JSON через
  подменённый нативный диалог. Ошибок консоли 0.

## Аккаунты и телеметрия (2026-11-30)

- **Страница /account** (pages/account.tsx): вход/регистрация, переименование профиля,
  смена пароля (другие сессии завершаются), список устройств/сессий с отзывом,
  endpoint, удаление в два шага, consent-карточка. Статус очереди опрашивается раз в 15 с.
- **Cloud** (main/core/cloud.ts): HTTPS-only endpoint (localhost разрешён), таймаут
  12 с, токен в `cloud-session.bin` через `safeStorage`; renderer токен не видит.
  IPC: cloud:status/register/login/logout/delete/updateProfile/changePassword/sessions/
  revokeSession/revokeOtherSessions/setEndpoint.
- **Telemetry** (main/core/telemetry.ts): opt-in, consent `2026-11-29`, allowlist
  app.start/page.view/feature.use/error/telemetry.consent, очередь до 100, flush 30 с/10 событий,
  установочный ID 32 hex. IPC: telemetry:status/set/event.
- **App.tsx** отправляет page.view на смену pathname; ошибки проглатываются.
- **Сервер** (server/src/server.mjs): аккаунты (scrypt, сессии 30 дней, SHA-256 токена),
  телеметрия, admin stats/licenses/retention, CORS allowlist, без сохранения IP.
  Тесты: server/test/server.test.mjs (34 assertion PASS), включая переименование профиля,
  смену пароля, список сессий, отзыв одной и всех чужих сессий.
- **UI**: command palette и Настройки → Данные содержат /account; i18n account.* в ru/en/zh;
  CSS `.account-*` и responsive 1060/780/560.

## Системная интеграция и производительность (2026-11-30)

- **Трей** (main/core/tray.ts, utils/accent-icon.ts): настоящее системное меню
  Windows через `Menu.setContextMenu` — ПКМ открывает его у иконки, а закрывается
  оно вместе с областью уведомлений (в том числе когда сворачивается стрелка
  скрытых иконок). Живое состояние TG WS, Zapret и WARP, переключатели,
  Start all/Stop all, Show window и Quit; во время запуска/остановки пункты
  блокируются. ЛКМ и двойной клик открывают главное окно. Иконка трея рисуется
  под акцент темы (utils/accent-icon.ts, BGRA). Кастомного окна-поповера больше нет.
- **Уведомления** (main/core/notifications.ts): иконка 64 px тонируется текущим
  акцентом; Windows может заменить её своим логотипом — это ограничение ОС.
- **Производительность**: страницы в routes/index.tsx загружаются через lazy +
  Suspense; ambient-background рисует не чаще 30 fps и замирает при hidden/blur;
  settings слушает config:updated, поэтому импорт и правки из другого окна
  видны сразу.
- **Адаптивный интерфейс** (main/utils/ui-scale.ts, renderer/lib/adaptive-layout.ts):
  `zoomFactor` = базовый масштаб из настроек × поправка на размер окна
  (0,92–1,14; итог ограничен 0,8–1,4). Renderer выставляет
  `html[data-density]`: `tiny` (<820 px или <560 px высоты) — рельс иконок,
  скрытые подзаголовки/описания, иконки вместо текста у обновления и запуска
  диагностики; `compact` (<1220 px или <740 px) — рельс без подписей и
  компактные отступы; `regular`; `large` (≥1420×840) — шире контент и больше
  отступы. Минимум окна снижен до 720×520, при низкой высоте из рельса уходят
  статус и карточка аккаунта, чтобы настройки оставались доступны.

## Деплой и сайт

- deploy/Dockerfile, docker-compose.yml, Caddyfile, .env.example, README.md.
- deploy/free/README.md — выбранная бесплатная схема: Oracle Always Free ARM
  (1 OCPU/6 GB), тот же Compose/Caddy/SQLite, DuckDNS, перенос на платный VPS.
  Это документация, не развёрнутый сервер: Docker в этой среде отсутствует.
- server/scripts/backup.mjs — VACUUM INTO, retention 14 дней.
- .github/workflows/release.yml — pnpm 10 + Node 24 + typecheck + build:win; unsigned.
- build/icon.ico — брендовая иконка 16–256 px, подключена через `win.icon`. Локальная
  сборка без admin может упасть на распаковке winCodeSign (symlink); включите Developer
  Mode или используйте CI. Проверочная сборка после оптимизации: `app.asar` 5,1 МБ
  (было 157,3), NSIS `Underworld_x64.exe` 87,0 МБ (было 192,2); для локальной
  проверки без rcedit добавлялся `-c.win.signAndEditExecutable=false`.
- site/: 4 тарифа + Team-strip, help-секция «Что именно не работает?», живая
  проверка сети и демо региона, JSON-LD SoftwareApplication/FAQPage, OG/Twitter,
  canonical и абсолютный `og:image` из `siteUrl`, 404, robots, legal.js (без inline JS
  из-за CSP). Мобильное меню — с 980 px, закрывается по ссылке и Escape.
- Obsidian vault: docs/obsidian/Underworld/ (MOC, архитектура, Pro, приватность, деплой,
  маркетинг, roadmap, ADR Electron/Rust).

## Ключевые файлы

| Что | Где |
|---|---|
| Тема/токены/все стили | src/renderer/src/assets/main.css |
| Сайдбар | components/app-sidebar.tsx, store/sidebar-store.ts |
| Внешний вид | store/appearance-store.ts, pages/settings.tsx |
| Пресеты тем | src/shared/theme-presets.ts |
| Цветовой пикер | components/color-wheel-picker.tsx |
| Трей и меню | main/core/tray.ts, utils/accent-icon.ts |
| Адаптивный масштаб | main/utils/ui-scale.ts, renderer/lib/adaptive-layout.ts |
| Предупреждение анимации | components/motion-warning.tsx, store/motion-warning-store.ts |
| Фон | components/ambient-background.tsx |
| WARP UI | pages/warp.tsx |
| WARP backend | src/main/core/warp.ts |
| IPC | src/main/utils/ipc.ts, src/renderer/src/utils/ipc.ts |
| Конфиг | src/shared/types/app.d.ts, src/main/utils/template.ts |
| i18n | src/renderer/src/i18n/{ru,en,zh}.ts |
| Pro UI | pages/pro.tsx, main/core/license.ts |
| Аккаунт UI | pages/account.tsx, assets/main.css (.account-*) |
| Cloud | main/core/cloud.ts, renderer/utils/ipc.ts |
| Telemetry | main/core/telemetry.ts, server/src/server.mjs |
| Деплой | deploy/, .github/workflows/release.yml |
| Obsidian | docs/obsidian/Underworld/00 Underworld MOC.md, 09 Current Handoff.md |

Конфиг: C:\Users\Pusha\AppData\Roaming\underworld-dev\config.yaml.
Новые ключи: sidebarAutoHide, neonStyle, opaqueButtons, motionOverride,
warp.endpoint, warp.mode, warp.country, cloudApiUrl, telemetryEnabled,
telemetryConsentVersion, telemetryInstallId. CONFIG_VERSION = 2.

## Проверка

В этом окружении npm.cmd/pwsh-обёртки иногда падают с EINVAL/UNKNOWN.
Надёжный путь — прямой node:

D:/nodejs/node.exe node_modules/typescript/bin/tsc --noEmit -p tsconfig.node.json --composite false
D:/nodejs/node.exe node_modules/typescript/bin/tsc --noEmit -p tsconfig.web.json --composite false
D:/nodejs/node.exe node_modules/electron-vite/bin/electron-vite.js build

Playwright Electron:
- перед запуском убить старые инстансы: taskkill /F /IM electron.exe
  (приложение single-instance, иначе ECONNRESET);
- executable: D:/Underworld/node_modules/electron/dist/electron.exe, args ['.'], cwd D:/Underworld;
- скриншоты: D:/Underworld/shots;
- готовые скрипты: C:/Users/Pusha/.deepai-code/scratch/underworld-tools/
  (stage-sidebar.mjs, stage-refine.mjs, audit.mjs).

Последний прогон: typecheck node/web 0, `electron-vite build` 0; серверные
тесты не затрагивались (ранее 34 PASS). Проверено CDP: 6 сетевых карточек,
2 активных адаптера, замер скорости 12–28 Мбит/с, 0 ошибок консоли; собранный
`app.asar` запущен отдельно и показал те же карточки, рабочий замер и копирование
адаптеров в буфер. Сайт:
help-секция переключает 4 сценария, мобильная вёрстка без горизонтального
скролла, JSON-LD парсится в `SoftwareApplication` + `FAQPage`; `node --check
site/app.js` проходит. Оптимизация: `app.asar` 157,3 → 5,1 МБ, NSIS 192,2 →
87,0 МБ. Не проверено: успешный выход Psiphon в выбранной стране (туннель в
этой сети не поднимается), оплата/выдача Pro-ключей, установка NSIS на чистую
Windows.
