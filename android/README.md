# Underworld для Android

Нативный клиент: аккаунт, подписка и trial, привязка Pro-ключа, срок, слоты,
устройства, каталог игр с честным RTT и бесплатный WARP через WireGuard.
Версия 0.1 — тестовая; release
пока **unsigned** и не предназначен для распространения.

## Что работает

- первый запуск с явным выбором анонимной диагностики (можно отказаться);
- вход и регистрация, вход через браузер по одноразовому коду устройства;
- тариф, срок, места и 7-дневный trial Pro в экране «Аккаунт»;
- привязка ключа к аккаунту (`/api/account/licenses/claim`);
- активация ключа на телефоне (`/api/license/activate`);
- список лицензий, срок и занятые слоты;
- отключение, блокировка и разблокировка устройств;
- проверка `/api/health`;
- сессия в `EncryptedSharedPreferences` (Android Keystore);
- **WARP**: регистрация в Cloudflare, WireGuard-туннель, отключение, проверка
  фактического выхода по `/cdn-cgi/trace` (IP, colo, `warp=on`);
- **Shizuku (опционально)**: системная Private DNS — выключена, автоматически
  или Cloudflare `1.1.1.1`. Shizuku работает как shell (UID 2000), не root;
- **Игры**: каталог с сервера и TCP RTT до публичного адреса игры; маршруты
помечены «в разработке» и не выдаются за ускорение.

Полный лицензионный ключ не сохраняется; в зашифрованной сессии лежит только
токен. WARP-профиль (приватный ключ WireGuard) хранится отдельно в
`EncryptedSharedPreferences` и никогда не пишется в логи. Приложение
не отправляет телеметрию без явного согласия и не показывает фиктивные
переключатели.

## WARP: честные границы

WARP — бесплатный сервис Cloudflare, а не VPN-провайдер Underworld. Приложение:

- не продаёт WARP+ и не подменяет тариф;
- не обещает обход блокировок и анонимность: Cloudflare видит трафик, сайты
  видят IP Cloudflare;
- не включает kill switch и не запускает туннель после перезагрузки;
- при ошибке Cloudflare/провайдера показывает ошибку, а не зелёный статус.

В России WARP может быть недоступен у провайдера. Проверка `warp=on` нужна
именно для того, чтобы отличить реальный туннель от «подключено» в интерфейсе.
Регистрация WARP не использует аккаунт Underworld и не требует оплаты.

## Shizuku

Shizuku нужен только для Private DNS. Приложение не просит root и не
использует Shizuku для VPN, Zapret или hosts. В UserService передаются только
фиксированные операции из allowlist; произвольные shell-команды недоступны.

- Android 11+ — беспроводная отладка;
- Android 8–10 — только root-запуск Shizuku;
- без Shizuku экран «Сеть» и WARP продолжают работать.

## Чего нет в 0.1

Zapret, Telegram-прокси, изменение hosts, WARP+, автоматический запуск VPN,
игровые маршруты и оплата. Это следующие этапы, а не скрытые функции. Без адреса
API приложение честно показывает «Сервер не настроен» и не даёт войти.

## Стек

- Kotlin 2.0.21, Jetpack Compose (Material 3), NavigationBar;
- minSdk 26, target/compileSdk 35, JDK 17 bytecode;
- OkHttp 4.12 + kotlinx.serialization;
- WireGuard Android tunnel `1.0.20260102` (Apache-2.0), Shizuku API 13.1.5
  (Apache-2.0); тексты лицензий — в `third_party/`;
- Gradle 8.9 + AGP 8.7.3, wrapper в репозитории;
- Unbounded (SIL OFL) для заголовков, лицензия в `third_party/unbounded/OFL.txt`.

## Сборка

Нужны JDK 21 и Android SDK с platform 35 и build-tools 35.0.0.

```powershell
cd android
.\gradlew.bat :app:assembleDebug -Punderworld.apiUrl=https://api.example.com `
 -Punderworld.siteUrl=https://example.com
```

Без `-Punderworld.apiUrl` (или переменной `UNDERWORLD_API_URL`) собирается
APK, который показывает «Сервер не настроен». Адрес попадает в
`BuildConfig.API_URL` и не хранится в исходниках. `-Punderworld.siteUrl`
задаёт ссылку на кабинет и политику; если он пуст, используется `API_URL`.

Для локального API в эмуляторе:

```powershell
.\gradlew.bat :app:assembleDebug -Punderworld.apiUrl=http://10.0.2.2:8787
```

Debug-сборка разрешает cleartext только для локальной разработки. Release
запрещает HTTP и принимает только HTTPS. WARP и Shizuku не зависят от адреса
API.

## Результаты

- `app/build/outputs/apk/debug/app-debug.apk` — package
  `app.underworld.mobile.debug`, 35 191 210 Б, SHA-256
`625d1eef480905572a2d2ff40991d1f98c795134a2c65d759f1a5e2d7739a5e5`,
подписан debug-ключом, устанавливается. В этой сборке адрес API пуст — для
теста пересоберите с `-Punderworld.apiUrl`;
- `app/build/outputs/apk/release/app-release-unsigned.apk` — package
  `app.underworld.mobile`, **unsigned**, установить нельзя.

Release-подписи и keystore в репозитории нет. Не публикуйте unsigned APK и не
называйте его релизом. Для распространения нужен собственный keystore,
который хранится вне git.

## Проверки

```powershell
.\gradlew.bat :app:assembleDebug
.\gradlew.bat :app:lintDebug
.\gradlew.bat :app:assembleRelease
```

На 2026-12-03: debug и release собираются, lint — 0 errors. Release проходит
R8; WireGuard native-библиотеки не strip'ятся, это нормально. Tink требует
`-dontwarn` для Error Prone-аннотаций.

## Разрешения

- `INTERNET`, `ACCESS_NETWORK_STATE` — API, WARP и проверка сети;
- `moe.shizuku.manager.permission.API_V23` — доступ к Shizuku;
- `android.permission.INTERACT_ACROSS_USERS_FULL` — только для защиты
  `ShizukuProvider`; обычное приложение это разрешение не получает и не
  использует. Lint подавлен точечно.

VPN-разрешение Android запрашивается системным диалогом при первом
подключении. Отдельного `BIND_VPN_SERVICE` в манифесте приложения нет: его
объявляет WireGuard-библиотека внутри своего VpnService.

## Безопасность и данные

- `allowBackup=false`, правила `data_extraction_rules.xml` исключают
  `underworld_session.xml` и `underworld_warp.xml` из backup/transfer;
- Android ID преобразуется в `android-<id>`; если он недоступен, генерируется
  случайный UUID и хранится локально;
- ошибки API показываются по коду, без тела ответа и токена в логах;
- WARP-ключ создаётся на устройстве, публичная часть уходит в Cloudflare;
- Shizuku-команды фиксированы: чтение/запись Private DNS, без произвольного
  shell.

## Ограничения

- нет экрана смены пароля/e-mail — это остаётся в Windows-клиенте;
- нет удаления аккаунта из Android;
- нет push-уведомлений и фоновой синхронизации;
- нет оплаты в приложении: тариф и trial видны, но покупка идёт вручную в
Telegram
  [@EbbAniYLeim](https://t.me/EbbAniYLeim);
- WARP не проверен на живом устройстве в этом окружении: нет эмулятора/ADB.
  Собраны debug и release, проверены манифест и API-регистрация; подключение
  нужно проверить на телефоне.
