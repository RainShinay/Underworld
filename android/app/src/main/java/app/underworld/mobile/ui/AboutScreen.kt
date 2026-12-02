package app.underworld.mobile.ui

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalUriHandler
import androidx.compose.ui.unit.dp
import app.underworld.mobile.BuildConfig
import app.underworld.mobile.ui.components.ErrorBanner
import app.underworld.mobile.ui.components.Panel
import app.underworld.mobile.ui.components.QuietButton
import app.underworld.mobile.ui.components.ScreenHeader
import app.underworld.mobile.ui.components.SectionLabel
import app.underworld.mobile.ui.components.StatusPill
import app.underworld.mobile.ui.components.ValueRow
import app.underworld.mobile.ui.theme.Danger
import app.underworld.mobile.ui.theme.Lime
import app.underworld.mobile.ui.theme.Warning

@Composable
fun AboutScreen(
    state: AppState,
    apiConfigured: Boolean,
    apiHost: String,
    onCheck: () -> Unit,
    onDismissError: () -> Unit,
    modifier: Modifier = Modifier
) {
    val uri = LocalUriHandler.current
    val health = state.health

    LazyColumn(
        modifier = modifier.fillMaxSize(),
        contentPadding = PaddingValues(start = 20.dp, top = 18.dp, end = 20.dp, bottom = 28.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp)
    ) {
        item {
            ScreenHeader(
                kicker = "ПРИЛОЖЕНИЕ",
                title = "О приложении",
                subtitle = "Underworld для Android"
            )
        }
        if (state.error != null) {
            item { ErrorBanner(text = state.error, onDismiss = onDismissError) }
        }
        item {
            Panel {
                Text(
                    text = "Underworld",
                    style = MaterialTheme.typography.headlineMedium,
                    color = MaterialTheme.colorScheme.onBackground
                )
                Text(
                    text = "Версия " + BuildConfig.VERSION_NAME + " (" + BuildConfig.VERSION_CODE + ")",
                    style = MaterialTheme.typography.bodyMedium,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
                HorizontalDivider(color = MaterialTheme.colorScheme.outline.copy(alpha = 0.5f))
                ValueRow(
                    label = "Сервер",
                    value = if (apiConfigured) apiHost else "Не настроен"
                )
                StatusPill(
                    text = if (apiConfigured) "API НАСТРОЕН" else "API НЕ НАСТРОЕН",
                    color = if (apiConfigured) Lime else Warning
                )
                if (apiConfigured) {
                    QuietButton(
                        text = if (state.checkingHealth) "Проверяем…" else "Проверить соединение",
                        onClick = onCheck,
                        modifier = Modifier.fillMaxWidth(),
                        enabled = !state.checkingHealth
                    )
                    if (state.checkingHealth) {
                        CircularProgressIndicator(
                            modifier = Modifier.height(18.dp),
                            strokeWidth = 2.dp,
                            color = MaterialTheme.colorScheme.primary
                        )
                    }
                    if (health != null) {
                        Text(
                            text = health.text,
                            style = MaterialTheme.typography.bodySmall,
                            color = if (health.ok) Lime else Danger
                        )
                    }
                }
            }
        }
        item {
            Panel {
                SectionLabel("Что уже есть")
                Text(
                    text = "Вход в аккаунт, привязка ключа, активация на телефоне, срок, слоты, отключение и блокировка устройств.",
                    style = MaterialTheme.typography.bodyMedium,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
            }
        }
        item {
            Panel {
                SectionLabel("Сеть")
                Text(
                    text = "WARP на WireGuard: бесплатный туннель Cloudflare, проверка фактического IP и colo, ручное отключение. Профиль WARP хранится в зашифрованных настройках.",
                    style = MaterialTheme.typography.bodyMedium,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
                Text(
                    text = "Shizuku — опционально: только системная Private DNS. Без Shizuku WARP работает.",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
            }
        }
        item {
            Panel {
                SectionLabel("Чего пока нет")
                Text(
                    text = "Zapret, Telegram-прокси, изменение hosts, WARP+ и автоматический запуск VPN после перезагрузки. WARP может не работать у провайдера — приложение покажет реальную ошибку.",
                    style = MaterialTheme.typography.bodyMedium,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
            }
        }
        item {
            Panel {
                SectionLabel("Связь")
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text(
                        text = "@EbbAniYLeim",
                        style = MaterialTheme.typography.bodyMedium,
                        color = MaterialTheme.colorScheme.onSurface
                    )
                    TextButton(onClick = {
                        runCatching { uri.openUri("https://t.me/EbbAniYLeim") }
                    }) {
                        Text("Открыть")
                    }
                }
                Text(
                    text = "Полный ключ не сохраняется в приложении. В зашифрованной сессии хранится только токен.",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
            }
        }
        item {
            Text(
                text = "Сторонние компоненты: WireGuard Android и Shizuku API — Apache-2.0. Тексты лицензий в android/third_party/.",
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant
            )
        }
        item {
            Text(
                text = "Тестовая сборка. Не для продажи и не для установки на чужие устройства.",
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant
            )
        }
    }
}
