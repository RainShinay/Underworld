# Changelog

## 1.2.0 — 2026-12-05 (в разработке)

> Локальный пакет 1.2.0 собран; код из `app.asar` запускается на чистом профиле,
> но установщик ещё не публиковался и не проверялся установкой на чистую Windows.
> Последний публичный выпуск — 1.1.0; его ссылки, размеры и SHA-256 не менять
> до фактической загрузки и проверки новых файлов.

### Desktop

- **Двухфазный импорт конфигурации.** Вместо немедленной записи выбранный JSON
  проверяется по размеру (2 МиБ), глубине, числу ключей и версии. Приложение
  показывает предпросмотр изменений только по путям и типам, без значений и
  секретов, а также отдельно предупреждает, если в файле есть данные лицензии.
  Применение идёт по одноразовому токену с TTL 10 минут; перед записью
  создаётся снимок `before-import`, при ошибке записи выполняется откат.
  Массивы заменяются, неизвестные ключи перечисляются и отбрасываются,
  прототипы вычищаются. Импорт не изменяет `license`/`licenseDeviceId` и не
  может повысить тариф, даже если в файле подложены план и ключ Pro.
- **Безопасный обычный экспорт.** Бесплатный экспорт конфигурации теперь
  всегда вырезает `license`, `licenseDeviceId`, `tgws.secret` и `warp.key`,
  добавляет `redactedFields` и не мутирует живой конфиг. Для полного переноса
  лицензии и секретов предназначен отдельный шифрованный бэкап профилей.
- **Шифрованный бэкап профилей и подписок (Pro).** Локальный файл под паролем:
  AES-256-GCM, scrypt `N=32768, r=8, p=1, maxmem=64 MiB`, соль 16 Б, IV 12 Б.
  Проверяются версия схемы, размер и структура; восстановление требует
  подтверждения. Локальное создание и восстановление по-прежнему требуют
  локальную Pro-лицензию.
- **Облачные копии профилей (Pro-аккаунт).** В «Настройки → Данные» появилась
  отдельная карточка: явное согласие на каждую загрузку, пароль и его
  подтверждение, список, скачивание, удаление и очистка. На сервер уходит только
  непрозрачный конверт AES-256-GCM; пароль, открытые настройки и ключи остаются
  на устройстве. Сервер проверяет аккаунт и подписку, хранит до пяти копий по
  768 КиБ не дольше 90 дней, список/удаление/очистка привязаны к аккаунту.
  Восстановление идёт через общий одноразовый предпросмотр с подтверждением;
  облачная копия не требует локального Pro-ключа, потому что право уже
  проверено сервером. Загрузки на PostgreSQL сериализуются блокировкой строки
  аккаунта, поэтому параллельные устройства не могут превысить лимит. Тесты
  облачных копий — 7/7. API задеплоен в `underworld-api.vercel.app` 2026-12-05:
  health — 200, GET/DELETE без входа — 401; реальная Pro-загрузка на production
  не выполнялась.
- **Облачная история диагностики (Pro, только метаданные).** На Диагностике —
  карточка «Облачная история»: вход, PRO-гейт, явное согласие на каждую
  загрузку, список, удаление записи и очистка с подтверждением, ru/en/zh.
  Main сам читает локальную историю (до 20 прогонов) и сам собирает payload;
  renderer передаёт только `consent`. На сервер уходят дата, версия,
  длительность, счётчики и безопасные названия проблем. Полный отчёт, конфиг,
  ключи, секреты, пути, e-mail и произвольные поля не отправляются. Сервер
  требует Pro (`diagnostics-history`) и `consent: true`, проверяет поля,
  счётчики и ID, держит 180 дней и до 100 записей; список, удаление и очистка
  привязаны к аккаунту. Тесты: облачная диагностика 11/11. API задеплоен в
  `underworld-api.vercel.app`: GET/POST/DELETE без входа — 401, health и
  каталог — 200; реальная Pro-загрузка на production не выполнялась.
- **Сравнение проверок (Pro).** В карточке «Облачная история» два селектора
  выбирают базовый и новый прогон, а таблица показывает Δ по всего/OK/
  предупреждениям/ошибкам и длительности, плюс добавленные и исчезнувшие
  проблемы. Сравнение идёт только по уже загруженным метаданным, полные отчёты
  остаются локальными; новые серверные маршруты не нужны. Валидация отклоняет
  одинаковые ID, битые прогоны и одностороннюю длительность, не мутирует
  исходные данные; интерфейс на ru/en/zh. Тесты сравнения — 11/11 (включая
  отсутствие мутаций и отказ от невалидных прогонов).
- **Исправлен сдвиг аргумента IPC.** `h(fn)` срезает Electron-событие, но
  обработчики импорта были объявлены с первым `_event`; токен попадал в
  `_event`, импорт получал `undefined` и отвечал `CONFIG_IMPORT_INVALID`.
  Обработчики `config:importApply`/`config:importCancel` переведены на прямой
  аргумент; в тесты добавлена статическая защита от повторения.
- **Проверки.** Финальный `npm test` зелёный: лицензии 15/15, игры 6/6,
  бэкап 11/11, импорт 11/11, облачная диагностика 11/11, облачные копии 7/7,
  API — 133 проверки; оба typecheck и `electron-vite build` проходят. В собранном
  Electron проверены предпросмотр, предупреждение о лицензии, применение,
  снимок, сохранение исходной лицензии и перезапуск. Код из `app.asar`
  показывает версию 1.2.0 без ошибок консоли; сам `win-unpacked/Underworld.exe`
  в этой сессии не запускался — манифест требует администратора.
- **Локальный пакет.** `dist-release-1.2.0-cloudbackup`: установщик
  `Underworld_x64.exe` — 87 352 828 Б, SHA-256
  `4f2a534ce0df3c40ef3aa1a284e5dfd2858011cacba338f4f1abaeadaaf0e4da`;
  portable `Underworld_x64-portable.7z` — 79 499 760 Б, SHA-256
  `d939ed16574104cebabebe57b0504b16a6508c3e071ea0f1254019600f257ad2`.
  `latest.yml` — 1.2.0, блок-карта 93 152 Б, Authenticode `NotSigned`.
  `app.asar` с чистым профилем запущен в Electron: версия 1.2.0, карточка
  «Облачные копии профилей» отрисована, ошибок консоли нет; реальная загрузка
  и список копий — `docs/media/app-cloud-backup.png`. Сам NSIS-установщик в этой сессии не
  запускался: манифест требует администратора. Публичной загрузки ещё нет.

## 1.1.0 — 2026-12-04

### Desktop

- Каталог игр: бесплатный поиск по названию и жанру, чипы жанров со счётчиками, избранное в `localStorage` (`underworld.games.favorites.v1`, до 100 валидных id) и сброс фильтров. Pro-кнопка «Проверить избранные» замеряет до 5 игр и показывает RTT/джиттер/цели; серверный `PRO_REQUIRED`/`AUTH_REQUIRED` останавливает прогон с гейтом, а не подделывает результат. Страница Pro перечисляет четвёртую функцию (ru/en/zh).
- Трей снова нативный: ПКМ открывает системное меню Windows (`Menu.setContextMenu`) с живым состоянием TG WS, Zapret и WARP, переключателями, Start all/Stop all, Show window и Quit. Оно закрывается вместе с областью уведомлений и не висит поверх окон; кастомный popover `tray-menu.ts` удалён.
- Интерфейс масштабируется от размера окна: базовый масштаб из настроек умножается на поправку 0,92–1,14, а раскладка переключается между `large`/`regular`/`compact`/`tiny`. На узком окне сайдбар становится рельсом иконок, скрываются подзаголовки и описания, обновление и запуск диагностики остаются иконками с подсказками; на низком окне убираются второстепенные блоки. Минимум окна — 720×520.
- Главное окно при запуске разворачивается на рабочую область: на больших мониторах интерфейс больше не окружён чёрными полями рабочего стола. Оконный режим по-прежнему доступен кнопкой восстановления.
- Единый каркас внутренних страниц: WARP, TG WS, Zapret, Hosts, Diagnostics, Subscriptions, Pro, Account и Settings собраны на том же ритме, что и Главная — `.page-shell`/`.page-head` с надзаголовком, чипом состояния и стрелкой назад, акцентная карточка-обзор, панели `.uw-panel` на `surface-1` и сетки `.page-stack`/`.page-grid`.
- Белые неоновые обводки и `text-white`/`bg-white` убраны из внутренних страниц: контуры, кнопки и акценты берутся из `--accent`, как на Главной.
- `PageTopBar` и `ActionBar` больше не используются страницами: назад и статус живут в `PageHeader`, дублирование заголовка и стрелки убрано.
- Метрики Zapret и подписи карточек переведены (ru/en/zh) вместо английских строк в разметке.
- Короткие страницы встают по центру свободной высоты (обёртка `.page-stage`, `justify-content: safe center`): TG WS, WARP, Hosts и Pro больше не прижимаются к верху и не оставляют пустоту снизу, а длинные страницы по-прежнему начинаются сверху и не обрезаются.
- Settings перестроены: язык — отдельной строкой, разделы — сеткой Home-карточек (иконка в плашке, название, число параметров) во всю ширину, панель параметров под ними. Семь плиток больше не висят в колонке напротив одного контрола и не оставляют пустое место сбоку; добавлен восьмой раздел «Горячие клавиши».
- Новые действия: Diagnostics — «Копировать отчёт» (JSON в буфер) и «Логи» (экспорт файла журнала без Pro), Hosts — копирование текущих записей и переведённая подпись метрики, WARP — копирование endpoint и история проверок выхода (время, colo, RTT) в правой колонке.
- Главная: кнопка обновления перезапрашивает статусы TG WS, Zapret, WARP и бинарников через `Promise.allSettled` без перезагрузки и сохраняет прокрутку; массовая кнопка запускает все неактивные сервисы, а при полном запуске останавливает все. Частичные ошибки перечисляются по именам, тост «Готово: {n}» не ломает русскую грамматику; новые строки переведены на ru/en/zh.
- История диагностики: каждый прогон автоматически сохраняется локально (до 20 отчётов), в списке видны дата, версия, длительность и число замечаний, а сохранённый отчёт открывается целиком. Очистка удаляет историю после подтверждения и закрывает открытый прошлый отчёт; на сервер ничего не уходит. В список отдаются только метаданные, полный отчёт читается по ID. Добавлены IPC-обработчики, типы, переводы ru/en/zh и адаптивная панель на странице диагностики.
- Снимки настроек в «Настройки → Данные → Снимки»: до 10 локальных копий, ручное создание с причиной, автоматический снимок перед импортом и массовым запуском/остановкой, восстановление с подтверждением, автоснимок «Перед восстановлением» и предложение перезапуска. Полный конфиг хранится только на диске, в список отдаются метаданные; восстановление заменяет конфиг целиком. Тосты и подписи переведены на ru/en/zh.
- Свой фон: картинка, GIF или видео. Файл выбирается в системном проводнике (кнопка «Выбрать файл», ручной ввод пути убран), текущий файл и история недавних (до 8) показываются превью-карточками и переживают перезапуск — история лежит в `background.mediaHistory`. Файлы отдаются странице по схеме `uw-media:` из белого списка путей с поддержкой Range: видео играет с перемоткой, а подставить чужой путь в URL нельзя. Обои затемняются лёгкой вуалью ради читаемости, видео встаёт на паузу при скрытом окне, удалённый файл откатывается на штатный атмосферный фон.
- Акцент следует за своим фоном: при градиенте или сплошном цвете акцент интерфейса (кнопки, активные пункты, свечение, иконка трея и уведомлений) выводится из цветов фона, а пресет темы перестаёт его задавать и меняет только подложку и текст. Hue сохраняется, цвет доводится до читаемого на тёмной панели. В настройках это видно плашкой «Акцент берётся из фона», приглушёнными образцами пресетов и строкой с итоговым HEX. Серый и почти чёрный фон акцент не задают — hue у них нет, там остаётся тема.
- Приватность спрашивается один раз при первом запуске: вместо галочки в Аккаунте — свой экран с тем, какие обезличенные события уходят (версия, ОС, язык, экран, код ошибки), что не уходит никогда, и двумя равноправными ответами. Отказ тоже запоминается (`telemetryPromptVersion`), поэтому окно не возвращается; согласие хранится даже без настроенного сервера, а отключить статистику можно в любой момент в Аккаунте. «Включить статистику» после отказа открывает тот же экран.
- Сетевые инструменты: замер скорости скачиванием 5 МБ с `speed.cloudflare.com` (Мбит/с, время, объём) и список локальных адаптеров с IPv4/IPv6 и MAC. Оба бесплатны, работают локально; псевдоадаптеры, Teredo и link-local `fe80:` отфильтрованы, длинный IPv6 переносится.
- Список адаптеров копируется одной кнопкой в виде `Адаптер (IPv4): адрес · MAC` — удобно приложить к обращению; подтверждение «Скопировано» без тоста.
- WARP: выбор страны без WARP+ упрощён до одного селектора и кнопки «Применить и проверить». Toggle убран, подпись честно объясняет, что страну задаёт только Psiphon (`cfon`), а Direct оставляет выбор Cloudflare; после подключения приложение сравнивает фактический `loc` с выбранной страной.
- Сайт: пятая инструкция — «Диагностика и история проверок» с разбором статусов, локального хранения и очистки; хаб, лендинг, FAQ и футеры обновлены, `sitemap.xml` вырос до 9 URL.
- Упаковка: `app.asar` уменьшен с 157,3 МБ до 5,28 МБ (5 284 143 байт), NSIS-установщик — 87 099 970 байт, портативный 7z — 79 228 489 байт. Рендер-зависимости (`framer-motion`, `lucide-react`, `sonner`, `zustand`, `clsx`) перенесены в devDependencies, из архива исключены `shots`, `screenshots`, `docs`, `site`, `dist`, `server`, `deploy`, `.github`, карты и служебные каталоги. Оба артефакта собраны из одной пропатченной папки: внутри тот же `app.asar` и `Underworld.exe` с иконкой, версией 1.0.0 и описанием. Свежий `app.asar` запущен через Electron: 10 маршрутов, снимки и `tiny`-раскладка без ошибок; сам установщик не подписан и на чистой VM не установлен.

### Сайт

- Новая публичная `/support`: бот поддержки, личный Telegram, канал обновлений и почта. Контакты собираются из `config.js` и проверяются как Telegram username; пустой канал скрыт вместе со строкой, невалидный контакт отключает кнопку. Найден и исправлен баг, из-за которого полный `https://t.me/...` проверялся regex username и все ссылки поддержки оставались отключены. Ссылки добавлены в шапку, «Быструю помощь», футер, 404 и `sitemap.xml`; 7 контрактных тестов проверяют CSP, контакты, sitemap и локальные ссылки.
- Политика приватности 2.1: избранные игры в каталоге хранятся только в `localStorage` устройства и не отправляются на сервер.

### Android

- Android 0.1: бесплатный WARP через WireGuard — регистрация в Cloudflare, профиль в `EncryptedSharedPreferences`, перебор endpoint'ов, полный туннель и проверка фактического выхода по `/cdn-cgi/trace` (`warp=on`, IP, colo). Статус «подтверждён» появляется только после проверки; ошибки Cloudflare/провайдера видны в интерфейсе.
- Shizuku (опционально, без root) меняет только системную Private DNS: выключена, автоматически или Cloudflare `1.1.1.1`. UserService принимает фиксированные операции, произвольного shell нет. Без Shizuku WARP работает.
- Сборка: debug и release, lint — 0 ошибок. Release пока unsigned, без keystore; на живом устройстве WARP и Shizuku не проверены (в окружении нет ADB/эмулятора).

## 1.0.1 — 2026-12-04

- Каталог игр расширен до 42 популярных проектов; публичный каталог и Pro-проверка RTT на стороне API, выбор маршрута честно помечен `planned`.
- Исправлен устаревший адрес `api.underworld.com` в конфиге: миграция возвращает рабочий API, каталог и диагностика снова загружаются.
- Просроченная сессия очищается и превращается в `AUTH_REQUIRED`; экран игровых маршрутов показывает вход, а кнопка ведёт на страницу аккаунта.
- Публичные сборки вынесены в `RainShinay/Underworld-Releases`; сайт, ссылки на скачивание, SHA-256 и `app-update.yml` указывают на этот канал.
- Сайт задеплоен на `https://underworld-nu.vercel.app/`; canonical, OG, sitemap, robots и ссылки приложения используют рабочий адрес.

## 1.0.0 — 2026-11-30

### Desktop

- Neon UI v2: sidebar with auto-hide, four neon modes, animated background, compact action buttons.
- Ten routes with unified page framing and command palette (Ctrl/Cmd+K).
- Accounts: optional profile, login/register, encrypted session, profile rename, password change with session invalidation, device/session list with revoke-one and sign-out-other-devices, endpoint management, two-step account deletion.
- Sidebar auto-hide now slides smoothly, pushes page content aside instead of overlaying it, returns content to centre when closed, and toggles with its edge handle or Ctrl+B. Added a command-palette action.
- Enabling full animation always opens a performance warning first (settings and palette); it can be cancelled, and reduced mode stays one click away. If Windows requests reduced motion, Full is no longer disabled: the warning explains the override, confirmation saves `motionOverride`, and Reduced clears it.
- Intro splash now waits for the 2.85-second branding animation before exposing Skip, then auto-closes at 4.2 seconds; reduced mode uses 0.6/2.4 seconds. Skip is larger, brighter and only appears once the animation has played.
- Appearance: ten theme presets, including animated Aurora and Holo gradients, plus an HSV colour wheel with hue ring, saturation/value square, brightness slider and swatches for solid and gradient backgrounds. New presets persist correctly across restarts.
- Account is no longer a workspace nav item: a dedicated profile button now sits at the bottom of the sidebar, above core status and settings, and collapses to its avatar in the icon rail.
- Windows integration: right-click on the tray opens a custom dark accent popover with live service state, per-service toggles, Start all/Stop all, Show window and Quit; system notifications use an accent-tinted logo instead of the static icon.
- Performance: routes are lazy-loaded, the ambient canvas is capped at 30 fps and pauses when the window is hidden or unfocused, and settings now react to external `config:updated` events without reopening the page.
- Config replacement is now atomic on Windows; a forced quit during save no longer leaves the app without `config.yaml`.
- Anonymous telemetry: explicit opt-in, consent version, in-memory queue, 30-second flush, no PII.
- Pro: offline Ed25519 license, WARP endpoint auto-selection, diagnostics JSON export.
- WARP endpoint presets/scan, honest connection test and colo output.
- Russian, English and Chinese UI.
- Branded multi-size Windows icon and NSIS/portable artifacts.

### Server and site

- Zero-dependency Node 24 API: accounts, sessions, telemetry, admin stats, license issuing, retention.
- Static landing with four pricing tiers, Team contact strip, RU tips template, privacy policy and terms.
- Landing feature grid and FAQ now explain the content-pushing sidebar and animation performance guard.
- Новая секция «Что именно не работает?»: четыре сценария (Discord, Telegram, WARP, нужен другой регион), шаги и честные CTA вместо обещаний «переустановите».
- SEO: заголовок и описание под запросы WARP/Zapret/Telegram WS для Windows, расширенные Open Graph/Twitter-меты, JSON-LD `SoftwareApplication` + `FAQPage` с четырьмя вопросами, canonical и `og:url` из `siteUrl`.
- Кнопки «Поделиться» и «Скопировать ссылку» в CTA; при отсутствии Web Share API ссылка копируется, при запрете буфера — честное сообщение. `og:image`/`twitter:image` становятся абсолютными при заполненном `siteUrl`.
- Мобильная навигация включается уже с 980 px (планшеты больше не ломают шапку), меню закрывается по ссылке и Escape, шрифт пунктов 14 px, фон непрозрачный.
- Free-first deployment plan: one Oracle Cloud Always Free ARM VM runs the existing Compose/Caddy stack; paid VPS migration is documented as a database+DNS move (`deploy/free/README.md`).
- 404 page, robots.txt, social metadata, CSP-friendly legal scripts.
- Docker + Caddy deployment, healthcheck, online SQLite backups, GitHub Actions Windows release.

- SEO-гайды: `site/guides/` — хаб и статьи «WARP без WARP+», «Zapret на Windows», «Telegram WS», «Снимки настроек»; общий `guide.css`, Article/FAQ/Breadcrumb/ItemList JSON-LD и перекрёстные ссылки. `sitemap.xml` на 8 URL и `robots.txt` со ссылкой на карту сайта.
- Canonical и `og:url` статические на лендинге, privacy и terms (`https://underworld-nu.vercel.app/...`); `app.js` дополнительно строит canonical из текущего pathname. Домен пока не подтверждён — при смене заменить `siteUrl` и статические меты.
- В руководствах исправлена невидимая подпись кнопок внизу статьи: общее правило `.guide-body a` перекрашивало текст `.btn-primary` в цвет фона. Теперь CTA читаются на десктопе и мобильном (`#0b1008` на акцентной заливке).
- Лендинг: карточка «Снимки настроек» в возможностях и упоминание в бесплатном тарифе; блок «Что дальше в Pro» больше не обещает снимки как платную функцию. Pro: честная пометка «план, а не обещание даты»; `docs/SUBSCRIPTION.md` фиксирует, что двух текущих Pro-функций мало для автосписаний, а снимки уже бесплатны — дальше профили сценариев, история диагностики и sync.

### Known limitations

- No email verification, self-service password reset, billing or admin UI.
- Oracle Always Free deployment is documented but not yet executed; Docker/Caddy have not been validated on a live host.
- GitHub repository/releases are not publicly reachable without authentication, so download links remain intentionally empty.
- Installer is unsigned; Android release is also unsigned.
- Android WARP and Shizuku were built and linted, but not run on a physical device or emulator here. Cloudflare WARP may be blocked in Russia.
- Payment and tips links are templates until a real provider is configured.
- Legal operator details are placeholders.
