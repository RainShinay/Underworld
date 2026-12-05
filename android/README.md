# Underworld для Android

Нативный клиент: аккаунт, подписка и trial, привязка Pro-ключа, срок, слоты,
устройства, каталог игр с честным RTT и бесплатный WARP через WireGuard.
Версия 0.1 — тестовая, release подписан и опубликован: APK ставится
вручную из релиза, автообновлений нет.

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

- `app/build/outputs/apk/release/app-release-unsigned.apk` — package
  `app.underworld.mobile`, versionCode 3, 15 827 053 Б после выравнивания и
  подписи, схемы v2+v3, ставится поверх 0.1.x тем же ключом. SHA-256
  `c42a2af08e1ad1e0ecead9bd948a57a7a33ccdb4d18064f7ec450334b06b692e`.
  Готовый файл лежит в релизе
  [Underworld 1.3.4](https://github.com/RainShinay/Underworld-Releases/releases/tag/v1.3.4)
  как `Underworld-Android-0.1.2.apk`; APK 0.1.1 остаётся там же для отката. В сборке прописаны адреса API и сайта
  по умолчанию (`https://underworld-api.vercel.app`, `https://underworld-nu.vercel.app`).
- Что нового в 0.1.2: смена пароля прямо в приложении. Экран «Аккаунт» →
  «ПАРОЛЬ» → текущий пароль, новый от 10 символов → «Сменить пароль». Сервер
  сверяет текущий пароль сам, остальные сессии завершаются, этот телефон
  остаётся в системе. Удаление аккаунта на месте: пароль подтверждает действие,
  сессии закрываются, а привязанные ключи остаются в базе лицензий — их лучше
  сохранить заранее. Сборка и разбор APK проверены, на живом телефоне смена
  пароля и удаление ещё не прогонялись.
- Опубликованный APK перепроверен не по логам сборки, а по самому файлу из релиза:
  `apksigner verify` — схемы v2 и v3, сертификат
  `f71525b8b7d6182e6fd6a0531a599dc6596daabc6145f1a1b9504008728caa2e`;
  `aapt2 dump` — `minSdkVersion 26`, `targetSdkVersion 35`, `versionName 0.1.2`,
  `usesCleartextTraffic=false`, VPN-сервис объявлен с `BIND_VPN_SERVICE`,
  флага `debuggable` нет; в dex есть `auth/password`, `auth/account` и оба экрана,
  адреса API и сайта боевые, без `localhost` и `127.0.0.1`.
- `app/build/outputs/apk/debug/app-debug.apk` — package
  `app.underworld.mobile.debug`, отдельная сборка для тестов, подписана
  debug-ключом; адрес API в ней пуст, пока не пересоберёте с `-Punderworld.apiUrl`.
- `app/build/outputs/apk/release/app-release-unsigned.apk` — тот же код без
  подписи, установить нельзя; нужен только как промежуточный файл для подписи.

## Подпись релиза

Keystore и пароли хранятся вне репозитория (у владельца, в приватном
хранилище) — в git их нет и не будет. Потеряете keystore — новые версии
не установятся поверх старых, придётся просить удалить приложение.

```powershell
# 1. собрать unsigned APK
.\gradlew.bat :app:assembleRelease

# 2. выровнять и подписать
$bt = "<sdk>\build-tools\35.0.0"
& "$bt\zipalign.exe" -p -f 4 app\build\outputs\apk\release\app-release-unsigned.apk `
  app\build\outputs\apk\release\underworld-aligned.apk
java -jar "$bt\lib\apksigner.jar" sign `
  --ks <путь-к-keystore.jks> --ks-key-alias underworld `
  --ks-pass pass:<пароль> --key-pass pass:<пароль> `
  --out app\build\outputs\apk\release\underworld.apk `
  app\build\outputs\apk\release\underworld-aligned.apk

# 3. проверить подпись
java -jar "$bt\lib\apksigner.jar" verify --verbose --print-certs `
  app\build\outputs\apk\release\underworld.apk
```

Отпечаток сертификата (SHA-256):
`f71525b8b7d6182e6fd6a0531a599dc6596daabc6145f1a1b9504008728caa2e`.

## Установка на телефон

1. Скачать `Underworld-Android-0.1.2.apk` на телефон.
2. Открыть файл; Android спросит разрешение «Устанавливать неизвестные
   приложения» для браузера или проводника — разрешить только на один раз.
3. Play Protect может предупредить о непроверенном приложении: «Подробнее» →
   «Установить всё равно». Подпись не выдаёт себя за магазин.
4. При первом запуске выбрать, отправлять ли анонимную диагностику; без
   согласия приложение работает так же, но без телеметрии.
5. Войти в аккаунт Underworld или привязать Pro-ключ в экране «Аккаунт».

Обновления ставятся поверх: та же подпись и `versionCode` больше текущего.
Автообновления в Android-сборке нет — новый APK скачивается вручную.

Минимальные требования: Android 8.0 (API 26), 64-битный ARM или x86_64
эмулятор. Для WARP нужен WireGuard-разрешение (системный диалог), для
Private DNS — установленный Shizuku, без него экран сети работает.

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
