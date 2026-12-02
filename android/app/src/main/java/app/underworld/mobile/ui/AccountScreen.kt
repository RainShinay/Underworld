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
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalUriHandler
import androidx.compose.ui.unit.dp
import app.underworld.mobile.ui.components.Avatar
import app.underworld.mobile.ui.components.ErrorBanner
import app.underworld.mobile.ui.components.Panel
import app.underworld.mobile.ui.components.QuietButton
import app.underworld.mobile.ui.components.ScreenHeader
import app.underworld.mobile.ui.components.SectionLabel
import app.underworld.mobile.ui.components.StatusPill
import app.underworld.mobile.ui.components.ValueRow
import app.underworld.mobile.ui.theme.Lime

@Composable
fun AccountScreen(
    state: AppState,
    onLogout: () -> Unit,
    onDismissError: () -> Unit,
    modifier: Modifier = Modifier
) {
    val account = state.account ?: return
    var confirmLogout by rememberSaveable { mutableStateOf(false) }
    val uri = LocalUriHandler.current
    val name = account.name?.takeIf { it.isNotBlank() } ?: "Аккаунт"
    val plan = account.plan?.takeIf { it.isNotBlank() && it != "free" }

    LazyColumn(
        modifier = modifier.fillMaxSize(),
        contentPadding = PaddingValues(start = 20.dp, top = 18.dp, end = 20.dp, bottom = 28.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp)
    ) {
        item {
            ScreenHeader(
                kicker = "ПРОФИЛЬ",
                title = "Аккаунт",
                subtitle = "Вход, тариф и поддержка"
            )
        }
        if (state.error != null) {
            item { ErrorBanner(text = state.error, onDismiss = onDismissError) }
        }
        item {
            Panel {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Avatar(name)
                    Spacer(Modifier.width(14.dp))
                    Column(modifier = Modifier.weight(1f)) {
                        Text(
                            text = name,
                            style = MaterialTheme.typography.titleLarge,
                            color = MaterialTheme.colorScheme.onSurface
                        )
                        Spacer(Modifier.height(3.dp))
                        Text(
                            text = account.email,
                            style = MaterialTheme.typography.bodyMedium,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                    }
                    if (plan != null) {
                        StatusPill(text = "PRO", color = Lime)
                    }
                }
                HorizontalDivider(color = MaterialTheme.colorScheme.outline.copy(alpha = 0.5f))
                ValueRow("Тариф", plan ?: "Без Pro")
                formatDate(account.createdAt)?.let {
                    ValueRow("В Underworld с", it)
                }
                formatDate(account.planExpiresAt)?.let {
                    ValueRow("Pro до", it)
                }
            }
        }
        item {
            Panel {
                SectionLabel("Поддержка")
                Text(
                    text = "Вопросы по оплате, ключам и аккаунту — в Telegram продавца.",
                    style = MaterialTheme.typography.bodyMedium,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
                QuietButton(
                    text = "@EbbAniYLeim",
                    onClick = {
                        runCatching { uri.openUri("https://t.me/EbbAniYLeim") }
                    },
                    modifier = Modifier.fillMaxWidth()
                )
            }
        }
        item {
            Text(
                text = "Пароль, e-mail и удаление аккаунта меняются в приложении Underworld для Windows.",
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant
            )
        }
        item {
            QuietButton(
                text = "Выйти",
                onClick = { confirmLogout = true },
                modifier = Modifier.fillMaxWidth()
            )
        }
    }

    if (confirmLogout) {
        AlertDialog(
            onDismissRequest = { confirmLogout = false },
            title = { Text("Выйти из аккаунта?") },
            text = {
                Text("Сессия на этом телефоне будет завершена. Лицензия останется на сервере.")
            },
            confirmButton = {
                TextButton(onClick = {
                    confirmLogout = false
                    onLogout()
                }) {
                    Text("Выйти")
                }
            },
            dismissButton = {
                TextButton(onClick = { confirmLogout = false }) {
                    Text("Отмена")
                }
            }
        )
    }
}
