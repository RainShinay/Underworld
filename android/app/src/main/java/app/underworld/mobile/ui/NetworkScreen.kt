package app.underworld.mobile.ui

import android.app.Activity
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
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
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import app.underworld.mobile.net.WarpStatus
import app.underworld.mobile.shizuku.PrivateDnsMode
import app.underworld.mobile.shizuku.ShizukuState
import app.underworld.mobile.shizuku.openShizuku
import app.underworld.mobile.ui.components.ErrorBanner
import app.underworld.mobile.ui.components.Panel
import app.underworld.mobile.ui.components.PrimaryButton
import app.underworld.mobile.ui.components.QuietButton
import app.underworld.mobile.ui.components.ScreenHeader
import app.underworld.mobile.ui.components.SectionLabel
import app.underworld.mobile.ui.components.StatusPill
import app.underworld.mobile.ui.components.ValueRow
import app.underworld.mobile.ui.theme.Danger
import app.underworld.mobile.ui.theme.Lime
import app.underworld.mobile.ui.theme.TextMuted
import app.underworld.mobile.ui.theme.Warning

@Composable
fun NetworkScreen(
    viewModel: NetworkViewModel,
    modifier: Modifier = Modifier
) {
    val state by viewModel.state.collectAsStateWithLifecycle()
    val context = LocalContext.current
    val launcher = rememberLauncherForActivityResult(
        ActivityResultContracts.StartActivityForResult()
    ) { result ->
        if (result.resultCode == Activity.RESULT_OK) {
            viewModel.connect()
        } else {
            viewModel.onVpnPermissionDenied()
        }
    }

    val onWarpClick = {
        when (state.warp) {
            is WarpStatus.On -> viewModel.disconnect()
            is WarpStatus.Connecting -> Unit
            else -> {
                val intent = viewModel.vpnPermissionIntent()
                if (intent == null) viewModel.connect() else launcher.launch(intent)
            }
        }
    }

    val verified = state.exit?.warp == true
    val statusText = when (state.warp) {
        is WarpStatus.On -> if (verified) "WARP ПОДТВЕРЖДЁН" else "ТУННЕЛЬ ВКЛЮЧЁН"
        is WarpStatus.Connecting -> "ПОДКЛЮЧЕНИЕ"
        is WarpStatus.Error -> "ОШИБКА"
        WarpStatus.Off -> "ВЫКЛЮЧЕН"
    }
    val statusColor = when (state.warp) {
        is WarpStatus.On -> if (verified) Lime else Warning
        is WarpStatus.Connecting -> Warning
        is WarpStatus.Error -> Danger
        WarpStatus.Off -> TextMuted
    }

    LazyColumn(
        modifier = modifier.fillMaxSize(),
        contentPadding = PaddingValues(start = 20.dp, top = 20.dp, end = 20.dp, bottom = 28.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp)
    ) {
        item {
            ScreenHeader(
                kicker = "СЕТЬ",
                title = "WARP",
                subtitle = "Бесплатный WireGuard-туннель Cloudflare. Без аккаунта Underworld."
            )
        }
        state.error?.let { message ->
            item { ErrorBanner(text = message, onDismiss = viewModel::clearError) }
        }
        item {
            Panel {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    SectionLabel("Туннель")
                    StatusPill(text = statusText, color = statusColor)
                }
                Text(
                    text = when (val status = state.warp) {
                        is WarpStatus.On -> "Трафик приложений идёт через Cloudflare WARP. Проверьте фактический выход ниже."
                        is WarpStatus.Connecting -> "Регистрируем WARP и поднимаем WireGuard. Это может занять несколько секунд."
                        is WarpStatus.Error -> status.message
                        WarpStatus.Off -> "Туннель выключен. Включите его, чтобы направить трафик через Cloudflare."
                    },
                    style = MaterialTheme.typography.bodyMedium,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
                PrimaryButton(
                    text = when (state.warp) {
                        is WarpStatus.On -> "Отключить WARP"
                        is WarpStatus.Connecting -> "Подключаем…"
                        else -> "Подключить WARP"
                    },
                    onClick = onWarpClick,
                    loading = state.warp is WarpStatus.Connecting,
                    enabled = state.warp !is WarpStatus.Connecting
                )
                HorizontalDivider(color = MaterialTheme.colorScheme.outline.copy(alpha = 0.5f))
                ValueRow(
                    label = "VPN-профиль",
                    value = if (state.hasProfile) "сохранён" else "будет создан"
                )
                ValueRow(
                    label = "Режим",
                    value = "WireGuard · full tunnel"
                )
                ValueRow(
                    label = "Kill switch",
                    value = "нет"
                )
            }
        }
        item {
            Panel {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    SectionLabel("Проверка выхода")
                    if (state.checking) {
                        Text(
                            text = "запрос…",
                            style = MaterialTheme.typography.bodySmall,
                            color = Warning
                        )
                    }
                }
                Text(
                    text = "Запрос к Cloudflare trace показывает, какой IP видит сайт и подтверждён ли WARP. Это не тест скорости.",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
                ValueRow("Публичный IP", state.exit?.ip ?: "не проверен")
                ValueRow("Cloudflare colo", state.exit?.colo ?: "—")
                ValueRow(
                    label = "WARP на выходе",
                    value = when {
                        state.exit == null -> "—"
                        state.exit?.warp == true -> "подтверждён"
                        else -> "не подтверждён"
                    }
                )
                ValueRow("Задержка", state.exit?.let { it.latencyMs.toString() + " мс" } ?: "—")
                QuietButton(
                    text = if (state.checking) "Проверяем…" else "Проверить выход",
                    onClick = viewModel::checkExit,
                    modifier = Modifier.fillMaxWidth(),
                    enabled = !state.checking
                )
                Text(
                    text = "Если WARP включён, но проверка пишет «не подтверждён», туннель не работает. Приложение не показывает зелёный статус без доказательства.",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
            }
        }
        item {
            Panel {
                SectionLabel("Сеть устройства")
                ValueRow("Подключение", state.info?.transport ?: "проверяем…")
                ValueRow("VPN в системе", if (state.info?.vpnActive == true) "активен" else "нет")
                ValueRow("Локальный IPv4", state.info?.localIp ?: "—")
                Spacer(Modifier.height(2.dp))
                QuietButton(
                    text = "Обновить сетевые данные",
                    onClick = viewModel::refreshNetwork,
                    modifier = Modifier.fillMaxWidth()
                )
            }
        }
        item {
            ShizukuPanel(
                state = state.shizuku,
                onRefresh = viewModel::refreshShizuku,
                onRequest = viewModel::requestShizukuPermission,
                onOpen = { openShizuku(context) },
                onPrivateDns = viewModel::setPrivateDns
            )
        }
        item {
            Panel {
                SectionLabel("Честно")
                Text(
                    text = "WARP не делает вас анонимным: Cloudflare видит трафик, а сайты видят IP Cloudflare. В России WARP может быть недоступен у провайдера — тогда будет ошибка, а не имитация подключения.",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
                Text(
                    text = "Zapret, Telegram-прокси и изменение hosts на Android не реализованы: для них нужен отдельный сетевой движок. Shizuku не выдаёт VPN-разрешение и не обходит блокировки.",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
                if (state.hasProfile) {
                    HorizontalDivider(color = MaterialTheme.colorScheme.outline.copy(alpha = 0.5f))
                    Text(
                        text = "Сброс удалит локальный WARP-ключ. Следующее подключение создаст новый профиль.",
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                    QuietButton(
                        text = "Сбросить WARP-профиль",
                        onClick = viewModel::resetProfile,
                        modifier = Modifier.fillMaxWidth(),
                        enabled = state.warp !is WarpStatus.Connecting
                    )
                }
            }
        }
        item {
            Text(
                text = "WARP — сервис Cloudflare. Underworld не продаёт WARP+ и не обещает обход блокировок.",
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant
            )
        }
    }
}


@Composable
private fun ShizukuPanel(
    state: ShizukuState,
    onRefresh: () -> Unit,
    onRequest: () -> Unit,
    onOpen: () -> Unit,
    onPrivateDns: (PrivateDnsMode) -> Unit
) {
    val statusText = when {
        !state.installed -> "НЕ УСТАНОВЛЕН"
        !state.running -> "НЕ ЗАПУЩЕН"
        !state.permission -> "НЕТ РАЗРЕШЕНИЯ"
        !state.connected -> "ПОДКЛЮЧЕНИЕ"
        else -> "ГОТОВ"
    }
    val statusColor = when {
        !state.installed || !state.running -> TextMuted
        !state.permission || !state.connected -> Warning
        else -> Lime
    }

    Panel {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            SectionLabel("Shizuku · опционально")
            StatusPill(text = statusText, color = statusColor)
        }
        Text(
            text = "Помощник для системной Private DNS. WARP работает без него. Shizuku запускается как shell (UID 2000), не как root.",
            style = MaterialTheme.typography.bodySmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant
        )
        when {
            !state.installed -> {
                Text(
                    text = "Shizuku не найден. Установите его отдельно, если хотите менять Private DNS без root.",
                    style = MaterialTheme.typography.bodyMedium,
                    color = MaterialTheme.colorScheme.onSurface
                )
                QuietButton(
                    text = "Открыть сайт Shizuku",
                    onClick = onOpen,
                    modifier = Modifier.fillMaxWidth()
                )
            }
            !state.running -> {
                Text(
                    text = "Shizuku установлен, но сервис не запущен. Запустите Shizuku через беспроводную отладку (Android 11+) или root.",
                    style = MaterialTheme.typography.bodyMedium,
                    color = MaterialTheme.colorScheme.onSurface
                )
                QuietButton(
                    text = "Открыть Shizuku",
                    onClick = onOpen,
                    modifier = Modifier.fillMaxWidth()
                )
            }
            !state.permission -> {
                Text(
                    text = "Нужно разрешение Shizuku для этого приложения. Диалог откроет сам Shizuku.",
                    style = MaterialTheme.typography.bodyMedium,
                    color = MaterialTheme.colorScheme.onSurface
                )
                QuietButton(
                    text = "Разрешить Shizuku",
                    onClick = onRequest,
                    modifier = Modifier.fillMaxWidth()
                )
            }
            !state.connected -> {
                Text(
                    text = "Подключаем shell-сервис…",
                    style = MaterialTheme.typography.bodyMedium,
                    color = MaterialTheme.colorScheme.onSurface
                )
                QuietButton(
                    text = "Обновить состояние",
                    onClick = onRefresh,
                    modifier = Modifier.fillMaxWidth()
                )
            }
            else -> {
                ValueRow("Private DNS", state.privateDns ?: "—")
                Text(
                    text = "Меняется системная настройка Android. Если сеть не поддерживает DoT, DNS может не работать — верните «Автоматически».",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
                PrivateDnsMode.entries.forEach { mode ->
                    val selected = state.privateDns == mode.label
                    QuietButton(
                        text = (if (selected) "✓ " else "") + mode.label,
                        onClick = { onPrivateDns(mode) },
                        modifier = Modifier.fillMaxWidth(),
                        enabled = !state.busy
                    )
                }
                QuietButton(
                    text = "Обновить состояние Shizuku",
                    onClick = onRefresh,
                    modifier = Modifier.fillMaxWidth(),
                    enabled = !state.busy
                )
            }
        }
        state.message?.let { message ->
            Text(
                text = message,
                style = MaterialTheme.typography.bodySmall,
                color = Warning
            )
        }
    }
}
