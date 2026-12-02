package app.underworld.mobile.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Add
import androidx.compose.material.icons.outlined.Key
import androidx.compose.material.icons.outlined.MoreVert
import androidx.compose.material.icons.outlined.Refresh
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import app.underworld.mobile.data.Device
import app.underworld.mobile.data.License
import app.underworld.mobile.ui.components.ErrorBanner
import app.underworld.mobile.ui.components.IconAction
import app.underworld.mobile.ui.components.Panel
import app.underworld.mobile.ui.components.PrimaryButton
import app.underworld.mobile.ui.components.QuietButton
import app.underworld.mobile.ui.components.ScreenHeader
import app.underworld.mobile.ui.components.SectionLabel
import app.underworld.mobile.ui.components.StatusPill
import app.underworld.mobile.ui.theme.Danger
import app.underworld.mobile.ui.theme.Lime
import app.underworld.mobile.ui.theme.Line
import app.underworld.mobile.ui.theme.Warning

private enum class DeviceAction { RELEASE, BLOCK, UNBLOCK }

private data class DevicePrompt(
    val licenseId: String,
    val device: Device,
    val action: DeviceAction
)

@Composable
fun LicensesScreen(
    state: AppState,
    onRefresh: () -> Unit,
    onClaim: (String, () -> Unit) -> Unit,
    onActivate: (String, () -> Unit) -> Unit,
    onRelease: (String, Long, () -> Unit) -> Unit,
    onBlock: (String, Long, Boolean, () -> Unit) -> Unit,
    deviceLabel: String,
    onDismissError: () -> Unit,
    modifier: Modifier = Modifier
) {
    var claimOpen by rememberSaveable { mutableStateOf(false) }
    var activateOpen by rememberSaveable { mutableStateOf(false) }
    var prompt by remember { mutableStateOf<DevicePrompt?>(null) }

    fun openClaim() {
        onDismissError()
        claimOpen = true
    }

    fun openActivate() {
        onDismissError()
        activateOpen = true
    }

    LazyColumn(
        modifier = modifier.fillMaxSize(),
        contentPadding = PaddingValues(start = 20.dp, top = 18.dp, end = 20.dp, bottom = 28.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp)
    ) {
        item {
            ScreenHeader(
                kicker = "ДОСТУП",
                title = "Лицензии",
                subtitle = "Ключи, сроки и устройства вашего аккаунта",
                action = {
                    IconAction(
                        onClick = onRefresh,
                        enabled = !state.loadingLicenses
                    ) {
                        if (state.loadingLicenses) {
                            CircularProgressIndicator(
                                modifier = Modifier.size(18.dp),
                                strokeWidth = 2.dp,
                                color = MaterialTheme.colorScheme.primary
                            )
                        } else {
                            Icon(
                                Icons.Outlined.Refresh,
                                contentDescription = "Обновить"
                            )
                        }
                    }
                }
            )
        }

        if (state.error != null) {
            item {
                ErrorBanner(text = state.error, onDismiss = onDismissError)
            }
        }

        if (state.loadingLicenses && state.licenses.isEmpty()) {
            item {
                Box(
                    modifier = Modifier.fillMaxWidth().padding(vertical = 48.dp),
                    contentAlignment = Alignment.Center
                ) {
                    CircularProgressIndicator(
                        color = MaterialTheme.colorScheme.primary,
                        strokeWidth = 2.dp
                    )
                }
            }
        }

        if (!state.loadingLicenses && state.licenses.isEmpty()) {
            item {
                EmptyLicenses(onClaim = { openClaim() })
            }
        }

        items(items = state.licenses, key = { it.id }) { license ->
            LicenseCard(
                license = license,
                deviceLabel = deviceLabel,
                onActivate = { openActivate() },
                onDeviceAction = { device, action ->
                    onDismissError()
                    prompt = DevicePrompt(license.id, device, action)
                }
            )
        }

        if (state.licenses.isNotEmpty()) {
            item {
                QuietButton(
                    text = "Привязать ещё ключ",
                    onClick = { openClaim() },
                    modifier = Modifier.fillMaxWidth(),
                    enabled = !state.working
                )
            }
        }

        item {
            Text(
                text = "Ключ выдаётся вручную после оплаты. Сайт и приложение не списывают деньги и не показывают ложную оплату.",
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant
            )
        }
    }

    if (claimOpen) {
        KeyDialog(
            title = "Привязать ключ",
            body = "Ключ появится в аккаунте вместе со сроком и слотами. Полный ключ не сохраняется на телефоне.",
            confirm = "Привязать",
            working = state.working,
            error = state.error,
            onDismiss = { if (!state.working) claimOpen = false },
            onConfirm = { key ->
                onClaim(key) { claimOpen = false }
            }
        )
    }

    if (activateOpen) {
        KeyDialog(
            title = "Активировать на телефоне",
            body = "Ключ займёт один слот устройства " + deviceLabel + ". Позже его можно отключить или заблокировать.",
            confirm = "Активировать",
            working = state.working,
            error = state.error,
            onDismiss = { if (!state.working) activateOpen = false },
            onConfirm = { key ->
                onActivate(key) { activateOpen = false }
            }
        )
    }

    prompt?.let { current ->
        DeviceConfirmDialog(
            prompt = current,
            working = state.working,
            error = state.error,
            onDismiss = { if (!state.working) prompt = null },
            onConfirm = {
                if (current.action == DeviceAction.RELEASE) {
                    onRelease(current.licenseId, current.device.id) { prompt = null }
                } else {
                    onBlock(
                        current.licenseId,
                        current.device.id,
                        current.action == DeviceAction.BLOCK
                    ) { prompt = null }
                }
            }
        )
    }
}

@Composable
private fun EmptyLicenses(onClaim: () -> Unit) {
    Panel {
        Box(
            modifier = Modifier
                .size(56.dp)
                .background(MaterialTheme.colorScheme.primaryContainer, CircleShape),
            contentAlignment = Alignment.Center
        ) {
            Icon(
                Icons.Outlined.Key,
                contentDescription = null,
                tint = MaterialTheme.colorScheme.primary,
                modifier = Modifier.size(26.dp)
            )
        }
        Text(
            text = "Пока нет лицензий",
            style = MaterialTheme.typography.titleLarge,
            color = MaterialTheme.colorScheme.onSurface
        )
        Text(
            text = "Ключ выдаётся после оплаты в Telegram. Привяжите его здесь, чтобы видеть срок и управлять устройствами.",
            style = MaterialTheme.typography.bodyMedium,
            color = MaterialTheme.colorScheme.onSurfaceVariant
        )
        PrimaryButton(
            text = "Привязать ключ",
            onClick = onClaim
        )
    }
}

@Composable
private fun LicenseCard(
    license: License,
    deviceLabel: String,
    onActivate: () -> Unit,
    onDeviceAction: (Device, DeviceAction) -> Unit
) {
    val statusColor = when (license.status) {
        "active" -> Lime
        "expired" -> Warning
        "revoked" -> Danger
        else -> MaterialTheme.colorScheme.onSurfaceVariant
    }
    val devices = license.devices.filter { it.deactivatedAt == null }
    val used = maxOf(
        license.activations,
        license.devices.count { it.deactivatedAt == null }
    ).coerceIn(0, license.maxActivations)
    val fraction = if (license.maxActivations > 0) {
        used.toFloat() / license.maxActivations.toFloat()
    } else {
        0f
    }
    val date = formatDate(license.expiresAt)

    Panel {
        Row(
            modifier = Modifier.fillMaxWidth(),
            verticalAlignment = Alignment.Top
        ) {
            Column(modifier = Modifier.weight(1f)) {
                Text(
                    text = "Underworld Pro",
                    style = MaterialTheme.typography.titleLarge,
                    color = MaterialTheme.colorScheme.onSurface
                )
                Spacer(Modifier.height(4.dp))
                Text(
                    text = license.keyMask,
                    fontFamily = FontFamily.Monospace,
                    fontSize = 13.sp,
                    letterSpacing = 0.6.sp,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
            }
            Spacer(Modifier.width(8.dp))
            StatusPill(
                text = keyStatusLabel(license.status),
                color = statusColor
            )
        }

        Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween
            ) {
                Text(
                    text = if (license.status == "expired") {
                        "Истекла " + (date ?: "")
                    } else if (license.status == "revoked") {
                        "Отозвана " + (date ?: "")
                    } else {
                        "Действует до " + (date ?: "—")
                    },
                    style = MaterialTheme.typography.bodyMedium,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
                Text(
                    text = used.toString() + " / " + license.maxActivations,
                    style = MaterialTheme.typography.bodyMedium,
                    color = MaterialTheme.colorScheme.onSurface
                )
            }
            LinearProgressIndicator(
                progress = { fraction },
                modifier = Modifier.fillMaxWidth().height(4.dp),
                color = statusColor,
                trackColor = Line,
                strokeCap = androidx.compose.ui.graphics.StrokeCap.Round
            )
        }

        HorizontalDivider(color = MaterialTheme.colorScheme.outline.copy(alpha = 0.5f))

        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            SectionLabel("Устройства")
            Text(
                text = if (devices.isEmpty()) "Нет активных" else devices.size.toString(),
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant
            )
        }

        if (devices.isEmpty()) {
            Text(
                text = "Этот телефон ещё не активирован. Ключ займёт один слот.",
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant
            )
        } else {
            devices.forEach { device ->
                DeviceRow(
                    device = device,
                    onAction = { action -> onDeviceAction(device, action) }
                )
            }
        }

        QuietButton(
            text = "Активировать на этом телефоне",
            onClick = onActivate,
            modifier = Modifier.fillMaxWidth(),
            enabled = license.status == "active"
        )
    }
}

@Composable
private fun DeviceRow(
    device: Device,
    onAction: (DeviceAction) -> Unit
) {
    var menu by remember { mutableStateOf(false) }
    val blocked = device.blockedAt != null
    val color = if (blocked) Warning else Lime
    val detail = when {
        blocked -> "Заблокировано"
        device.lastSeenAt != null -> "Было в сети " + (formatRelative(device.lastSeenAt) ?: "")
        device.activatedAt != null -> "Добавлено " + (formatDate(device.activatedAt) ?: "")
        else -> "Без активности"
    }

    Row(
        modifier = Modifier
            .fillMaxWidth()
            .background(
                MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.55f),
                RoundedCornerShape(14.dp)
            )
            .padding(start = 12.dp, top = 10.dp, end = 2.dp, bottom = 10.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Column(modifier = Modifier.weight(1f)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text(
                    text = device.label,
                    style = MaterialTheme.typography.bodyMedium,
                    color = MaterialTheme.colorScheme.onSurface,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                    modifier = Modifier.weight(1f, fill = false)
                )
                Spacer(Modifier.width(8.dp))
                StatusPill(
                    text = if (blocked) "Блок" else "Активно",
                    color = color
                )
            }
            Spacer(Modifier.height(4.dp))
            Text(
                text = detail,
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant
            )
        }

        Box {
            IconButton(onClick = { menu = true }) {
                Icon(
                    Icons.Outlined.MoreVert,
                    contentDescription = "Действия с устройством"
                )
            }
            DropdownMenu(
                expanded = menu,
                onDismissRequest = { menu = false }
            ) {
                DropdownMenuItem(
                    text = { Text(if (blocked) "Разблокировать" else "Заблокировать") },
                    onClick = {
                        menu = false
                        onAction(if (blocked) DeviceAction.UNBLOCK else DeviceAction.BLOCK)
                    }
                )
                DropdownMenuItem(
                    text = { Text("Отключить") },
                    onClick = {
                        menu = false
                        onAction(DeviceAction.RELEASE)
                    }
                )
            }
        }
    }
}

@Composable
private fun DeviceConfirmDialog(
    prompt: DevicePrompt,
    working: Boolean,
    error: String?,
    onDismiss: () -> Unit,
    onConfirm: () -> Unit
) {
    val title = when (prompt.action) {
        DeviceAction.RELEASE -> "Отключить устройство?"
        DeviceAction.BLOCK -> "Заблокировать устройство?"
        DeviceAction.UNBLOCK -> "Разблокировать устройство?"
    }
    val body = when (prompt.action) {
        DeviceAction.RELEASE -> "Слот освободится. Чтобы вернуть устройство, понадобится снова активировать ключ."
        DeviceAction.BLOCK -> "Устройство не сможет использовать лицензию, пока вы его не разблокируете. Полезно, если телефон потерян."
        DeviceAction.UNBLOCK -> "Устройство снова сможет использовать лицензию."
    }
    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text(title) },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text(prompt.device.label, style = MaterialTheme.typography.titleMedium)
                Text(body, style = MaterialTheme.typography.bodyMedium)
                if (error != null) {
                    Text(
                        text = error,
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.error
                    )
                }
            }
        },
        confirmButton = {
            TextButton(
                onClick = { onConfirm() },
                enabled = !working
            ) {
                if (working) {
                    CircularProgressIndicator(
                        modifier = Modifier.size(16.dp),
                        strokeWidth = 2.dp
                    )
                } else {
                    Text(
                        when (prompt.action) {
                            DeviceAction.RELEASE -> "Отключить"
                            DeviceAction.BLOCK -> "Заблокировать"
                            DeviceAction.UNBLOCK -> "Разблокировать"
                        }
                    )
                }
            }
        },
        dismissButton = {
            TextButton(onClick = onDismiss, enabled = !working) {
                Text("Отмена")
            }
        }
    )
}

@Composable
private fun KeyDialog(
    title: String,
    body: String,
    confirm: String,
    working: Boolean,
    error: String?,
    onDismiss: () -> Unit,
    onConfirm: (String) -> Unit
) {
    var key by rememberSaveable { mutableStateOf("") }

    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text(title) },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Text(body, style = MaterialTheme.typography.bodyMedium)
                OutlinedTextField(
                    value = key,
                    onValueChange = { key = it.uppercase() },
                    modifier = Modifier.fillMaxWidth(),
                    label = { Text("Ключ лицензии") },
                    placeholder = { Text("UW-XXXXX-XXXXX-XXXXX-XXXXX") },
                    singleLine = true,
                    shape = RoundedCornerShape(14.dp),
                    keyboardOptions = KeyboardOptions(
                        capitalization = KeyboardCapitalization.Characters,
                        keyboardType = KeyboardType.Ascii,
                        imeAction = ImeAction.Done
                    ),
                    keyboardActions = KeyboardActions(
                        onDone = { if (key.isNotBlank() && !working) onConfirm(key) }
                    ),
                    colors = OutlinedTextFieldDefaults.colors(
                        focusedBorderColor = MaterialTheme.colorScheme.primary,
                        unfocusedBorderColor = MaterialTheme.colorScheme.outline,
                        cursorColor = MaterialTheme.colorScheme.primary,
                        focusedLabelColor = MaterialTheme.colorScheme.primary
                    )
                )
                if (error != null) {
                    Text(
                        text = error,
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.error
                    )
                }
            }
        },
        confirmButton = {
            TextButton(
                onClick = { onConfirm(key) },
                enabled = key.isNotBlank() && !working
            ) {
                if (working) {
                    CircularProgressIndicator(
                        modifier = Modifier.size(16.dp),
                        strokeWidth = 2.dp
                    )
                } else {
                    Text(confirm)
                }
            }
        },
        dismissButton = {
            TextButton(onClick = onDismiss, enabled = !working) {
                Text("Отмена")
            }
        }
    )
}
