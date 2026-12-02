# Underworld для Android

Нативный клиент-компаньон: аккаунт, привязка Pro-ключа, срок, слоты и
управление устройствами. Версия 0.1 **не является VPN** и не меняет сетевой
трафик.

## Что уже работает

- вход и регистрация через существующий API (`/api/auth/*`);
- привязка ключа к аккаунту (`/api/account/licenses/claim`);
- активация ключа на телефоне (`/api/license/activate`);
- список лицензий, срок и занятые слоты;
- отключение, блокировка и разблокировка устройств;
- проверка `/api/health`;
- сессия в `EncryptedSharedPreferences` (Android Keystore).

Полный ключ не сохраняется. В зашифрованной сессии лежит только токен.
Приложение не отправляет телеметрию и не показывает фиктивные переключатели.

## Чего нет в 0.1

WARP, Zapret, Telegram-прокси, hosts и VpnService. Это следующие этапы, а не
скрытые функции. Без адреса API приложение честно показывает «Сервер не
настроен» и не даёт войти.

## Стек

- Kotlin 2.0.21, Jetpack Compose (Material 3), NavigationBar;
- minSdk 26, target/compileSdk 35, JDK 17 bytecode;
- OkHttp 4.12 + kotlinx.serialization;
- Gradle 8.9 + AGP 8.7.3, wrapper в репозитории;
- Unbounded (SIL OFL) для заголовков, лицензия в `third_party/unbounded/OFL.txt`.

## Сборка

Нужны JDK 21 и Android SDK с platform 35 и build-tools 35.0.0.

```powershell
cd android
.\gradlew.bat :app:assembleDebug -Punderworld.apiUrl=https://api.example.com
```

Без `-Punderworld.apiUrl` (или переменной `UNDERWORLD_API_URL`) собирается
APK, который показывает «Сервер не настроен». Адрес попадает в
`BuildConfig.API_URL` и не хранится в исходниках.

Для локального API в эмуляторе:

```powershell
.\gradlew.bat :app:assembleDebug -Punderworld.apiUrl=http://10.0.2.2:8787
```

Debug-сборка разрешает cleartext только для локальной разработки. Release
запрещает HTTP и принимает только HTTPS.

## Результаты

- `app/build/outputs/apk/debug/app-debug.apk` — package
  `app.underworld.mobile.debug`, подписан debug-ключом, устанавливается;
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

На 2026-12-03: debug и release собираются, lint — 0 errors, 7 предупреждений
(версии зависимостей и `enableOnBackInvokedCallback` для API < 33). Release
проходит R8; Tink требует `-dontwarn` для Error Prone-аннотаций.

## Безопасность и данные

- `INTERNET` и `ACCESS_NETWORK_STATE`; других разрешений нет;
- `allowBackup=false`, правила `data_extraction_rules.xml` исключают
  `underworld_session.xml` из backup/transfer;
- Android ID преобразуется в `android-<id>`; если он недоступен, генерируется
  случайный UUID и хранится локально;
- ошибки API показываются по коду, без тела ответа и токена в логах.

## Ограничения

- нет экрана смены пароля/e-mail — это остаётся в Windows-клиенте;
- нет удаления аккаунта из Android;
- нет push-уведомлений и фоновой синхронизации;
- нет выбора тарифа и оплаты: ключ выдаётся вручную в Telegram
  [@EbbAniYLeim](https://t.me/EbbAniYLeim).
