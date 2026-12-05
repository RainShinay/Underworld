package app.underworld.mobile.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Devices
import androidx.compose.material.icons.outlined.Key
import androidx.compose.material.icons.outlined.OpenInBrowser
import androidx.compose.material.icons.outlined.Shield
import androidx.compose.material.icons.outlined.Verified
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import app.underworld.mobile.BuildConfig
import app.underworld.mobile.data.Account
import app.underworld.mobile.data.License
import app.underworld.mobile.data.Subscription
import app.underworld.mobile.ui.components.Avatar
import app.underworld.mobile.ui.components.Panel
import app.underworld.mobile.ui.components.PrimaryButton
import app.underworld.mobile.ui.components.QuietButton
import app.underworld.mobile.ui.components.ScreenHeader
import app.underworld.mobile.ui.components.SectionLabel
import app.underworld.mobile.ui.components.StatusPill
import app.underworld.mobile.ui.components.ValueRow
import app.underworld.mobile.ui.theme.Lime
import app.underworld.mobile.ui.theme.Warning

@Composable
fun AccountScreen(
 account: Account,
 licenses: List<License>,
 loading: Boolean,
 working: Boolean,
 error: String?,
 onRefresh: () -> Unit,
 onOpenWeb: () -> Unit,
 onStartTrial: () -> Unit,
 onTelemetryChange: (Boolean) -> Unit,
 onClaim: (String, () -> Unit) -> Unit,
 onRelease: (String, Long, () -> Unit) -> Unit,
 onSetBlocked: (String, Long, Boolean, () -> Unit) -> Unit,
 onLogout: () -> Unit,
 onChangePassword: (String, String) -> Unit,
 onDeleteAccount: (String) -> Unit
) {
 var confirmLogout by remember { mutableStateOf(false) }
 var confirmDelete by remember { mutableStateOf(false) }
 var deletePassword by remember { mutableStateOf("") }
 var currentPassword by remember { mutableStateOf("") }
 var newPassword by remember { mutableStateOf("") }
 var key by remember { mutableStateOf("") }
 var telemetry by remember(account.telemetryOptIn) { mutableStateOf(account.telemetryOptIn) }
 val subscription = account.subscription
 val isPro = subscription?.active == true || account.plan == "pro"

 Column(
 modifier = Modifier
 .fillMaxSize()
 .background(MaterialTheme.colorScheme.background)
 .windowInsetsPadding(WindowInsets.safeDrawing)
 .verticalScroll(rememberScrollState())
 .padding(horizontal = 20.dp, vertical = 18.dp)
 ) {
 Row(verticalAlignment = Alignment.CenterVertically) {
 Avatar(account.name ?: account.email, size = 56)
 Spacer(Modifier.width(12.dp))
 Column(modifier = Modifier.weight(1f)) {
 Text(
 text = account.name ?: "Underworld ID",
 style = MaterialTheme.typography.titleLarge,
 color = MaterialTheme.colorScheme.onBackground
 )
 Text(
 text = account.email,
 style = MaterialTheme.typography.bodySmall,
 color = MaterialTheme.colorScheme.onSurfaceVariant
 )
 }
 StatusPill(
 text = if (isPro) "PRO" else "FREE",
 color = if (isPro) Lime else MaterialTheme.colorScheme.onSurfaceVariant
 )
 }
 Spacer(Modifier.height(20.dp))

 if (error != null) {
 Text(
 text = error,
 style = MaterialTheme.typography.bodySmall,
 color = MaterialTheme.colorScheme.error
 )
 Spacer(Modifier.height(10.dp))
 }

 Panel {
 Row(
 modifier = Modifier.fillMaxWidth(),
 verticalAlignment = Alignment.CenterVertically
 ) {
 Icon(Icons.Outlined.Verified, contentDescription = null, tint = Lime)
 Spacer(Modifier.width(10.dp))
 Column(modifier = Modifier.weight(1f)) {
 Text(
 text = if (isPro) "Underworld Pro" else "Underworld Free",
 style = MaterialTheme.typography.titleLarge,
 color = MaterialTheme.colorScheme.onSurface
 )
 Text(
 text = planSource(subscription),
 style = MaterialTheme.typography.bodySmall,
 color = MaterialTheme.colorScheme.onSurfaceVariant
 )
 }
 }
 ValueRow("Действует до", formatPlanDate(subscription?.expiresAt ?: account.planExpiresAt))
 ValueRow("Устройства", ((subscription?.seats ?: 1).toString() + " в подписке"))
 if (isPro && !subscription?.features.isNullOrEmpty()) {
 Text(
 text = "Pro активен. Спасибо, что поддерживаете разработку.",
 style = MaterialTheme.typography.bodySmall,
 color = Lime
 )
 } else {
 Text(
 text = "Бесплатная база не ограничена по времени. Pro открывает автоматизацию, игровые маршруты и расширенную диагностику.",
 style = MaterialTheme.typography.bodySmall,
 color = MaterialTheme.colorScheme.onSurfaceVariant
 )
 }
 if (account.trialAvailable) {
 PrimaryButton(
 text = "Активировать Pro на 7 дней",
 onClick = onStartTrial,
 loading = working
 )
 } else if (!isPro) {
 PrimaryButton(
 text = "Оформить Pro",
 onClick = onOpenWeb
 )
 }
 QuietButton(
 text = "Открыть личный кабинет в браузере",
 onClick = onOpenWeb,
 modifier = Modifier.fillMaxWidth()
 )
 }

 Spacer(Modifier.height(18.dp))
 SectionLabel("ЧТО ДОСТУПНО")
 Spacer(Modifier.height(10.dp))
 Panel {
 val features = account.features
 if (features.isEmpty()) {
 Text(
 text = "Базовый доступ: подключение, лицензии и диагностика.",
 style = MaterialTheme.typography.bodyMedium,
 color = MaterialTheme.colorScheme.onSurfaceVariant
 )
 } else {
 features.take(6).forEach { id ->
 Row(verticalAlignment = Alignment.CenterVertically) {
 Text(
 text = "✓",
 color = Lime,
 fontWeight = FontWeight.Bold
 )
 Spacer(Modifier.width(8.dp))
 Text(
 text = featureLabel(id),
 style = MaterialTheme.typography.bodyMedium,
 color = MaterialTheme.colorScheme.onSurface
 )
 }
 }
 if (features.size > 6) {
 Text(
 text = "и ещё " + (features.size - 6).toString() + " функций",
 style = MaterialTheme.typography.bodySmall,
 color = MaterialTheme.colorScheme.onSurfaceVariant
 )
 }
 }
 if (!isPro) {
 Text(
 text = "В Pro: автовыбор WARP, экспорт диагностики, профили, игровые маршруты, несколько устройств и приоритетная поддержка.",
 style = MaterialTheme.typography.bodySmall,
 color = MaterialTheme.colorScheme.onSurfaceVariant
 )
 }
 }

 Spacer(Modifier.height(18.dp))
 SectionLabel("ПРИВАТНОСТЬ")
 Spacer(Modifier.height(10.dp))
 Panel {
 Row(
 modifier = Modifier.fillMaxWidth(),
 verticalAlignment = Alignment.CenterVertically
 ) {
 Icon(Icons.Outlined.Shield, contentDescription = null, tint = Lime)
 Spacer(Modifier.width(10.dp))
 Column(modifier = Modifier.weight(1f)) {
 Text(
 text = "Анонимная диагностика",
 style = MaterialTheme.typography.titleMedium,
 color = MaterialTheme.colorScheme.onSurface
 )
 Text(
 text = "Только технические события. Без e-mail, ключей, IP и трафика.",
 style = MaterialTheme.typography.bodySmall,
 color = MaterialTheme.colorScheme.onSurfaceVariant
 )
 }
 Switch(
 checked = telemetry,
 onCheckedChange = {
 telemetry = it
 onTelemetryChange(it)
 }
 )
 }
 Text(
 text = if (telemetry) "Включена" else "Выключена",
 style = MaterialTheme.typography.bodySmall,
 color = if (telemetry) Lime else MaterialTheme.colorScheme.onSurfaceVariant
 )
 }

 Spacer(Modifier.height(18.dp))
 SectionLabel("ЛИЦЕНЗИИ")
 Spacer(Modifier.height(10.dp))
 Panel {
 if (licenses.isEmpty()) {
 Text(
 text = "Пока нет ключей. Вставьте ключ ниже или оформите Pro в браузере.",
 style = MaterialTheme.typography.bodyMedium,
 color = MaterialTheme.colorScheme.onSurfaceVariant
 )
 } else if (loading) {
 Text(
 text = "Обновляем лицензии…",
 style = MaterialTheme.typography.bodyMedium,
 color = MaterialTheme.colorScheme.onSurfaceVariant
 )
 } else {
 licenses.forEach { license ->
 LicenseBlock(
 license = license,
 onRelease = onRelease,
 onSetBlocked = onSetBlocked
 )
 }
 }
 }

 Spacer(Modifier.height(14.dp))
 Panel {
 Row(verticalAlignment = Alignment.CenterVertically) {
 Icon(Icons.Outlined.Key, contentDescription = null, tint = Lime)
 Spacer(Modifier.width(10.dp))
 Text(
 text = "Привязать ключ",
 style = MaterialTheme.typography.titleMedium,
 color = MaterialTheme.colorScheme.onSurface
 )
 }
 OutlinedTextField(
 value = key,
 onValueChange = { key = it },
 modifier = Modifier.fillMaxWidth(),
 label = { Text("Ключ UW-XXXX-XXXX-XXXX") },
 singleLine = true,
 shape = RoundedCornerShape(14.dp),
 colors = OutlinedTextFieldDefaults.colors(
 focusedBorderColor = MaterialTheme.colorScheme.primary,
 unfocusedBorderColor = MaterialTheme.colorScheme.outline,
 cursorColor = MaterialTheme.colorScheme.primary
 )
 )
 QuietButton(
 text = "Привязать",
 onClick = {
 onClaim(key) {}
 key = ""
 },
 modifier = Modifier.fillMaxWidth(),
 enabled = key.length >= 8 && !working
 )
 }

 Spacer(Modifier.height(14.dp))
 QuietButton(
 text = "Обновить данные",
 onClick = onRefresh,
 modifier = Modifier.fillMaxWidth(),
 enabled = !working
 )
 Spacer(Modifier.height(8.dp))
 TextButton(
 onClick = { confirmLogout = true },
 modifier = Modifier.fillMaxWidth().heightIn(min = 48.dp)
 ) {
 Text(
 text = "Выйти из аккаунта",
 color = MaterialTheme.colorScheme.onSurfaceVariant
 )
 }

 Spacer(Modifier.height(18.dp))
 SectionLabel("ПАРОЛЬ")
 Spacer(Modifier.height(10.dp))
 Panel {
 Text(
 text = "После смены остальные сессии завершатся, этот телефон останется в системе.",
 style = MaterialTheme.typography.bodySmall,
 color = MaterialTheme.colorScheme.onSurfaceVariant
 )
 Spacer(Modifier.height(10.dp))
 OutlinedTextField(
 value = currentPassword,
 onValueChange = { currentPassword = it },
 modifier = Modifier.fillMaxWidth(),
 label = { Text("Текущий пароль") },
 singleLine = true,
 visualTransformation = PasswordVisualTransformation(),
 shape = RoundedCornerShape(14.dp),
 colors = OutlinedTextFieldDefaults.colors(
 focusedBorderColor = MaterialTheme.colorScheme.primary,
 unfocusedBorderColor = MaterialTheme.colorScheme.outline,
 cursorColor = MaterialTheme.colorScheme.primary
 )
 )
 Spacer(Modifier.height(6.dp))
 OutlinedTextField(
 value = newPassword,
 onValueChange = { newPassword = it },
 modifier = Modifier.fillMaxWidth(),
 label = { Text("Новый пароль, от 10 символов") },
 singleLine = true,
 visualTransformation = PasswordVisualTransformation(),
 shape = RoundedCornerShape(14.dp),
 colors = OutlinedTextFieldDefaults.colors(
 focusedBorderColor = MaterialTheme.colorScheme.primary,
 unfocusedBorderColor = MaterialTheme.colorScheme.outline,
 cursorColor = MaterialTheme.colorScheme.primary
 )
 )
 Spacer(Modifier.height(6.dp))
 QuietButton(
 text = "Сменить пароль",
 onClick = { onChangePassword(currentPassword, newPassword) },
 modifier = Modifier.fillMaxWidth(),
 enabled = currentPassword.isNotEmpty() && newPassword.length >= 10 && !working
 )
 }
 Spacer(Modifier.height(18.dp))
 SectionLabel("УДАЛЕНИЕ АККАУНТА")
 Spacer(Modifier.height(10.dp))
 Panel {
 Text(
 text = "Аккаунт, подписка и сессии удаляются навсегда. Ключи остаются в базе лицензий, но отвязать их будет негде — сохраните их заранее.",
 style = MaterialTheme.typography.bodySmall,
 color = MaterialTheme.colorScheme.onSurfaceVariant
 )
 Spacer(Modifier.height(10.dp))
 OutlinedTextField(
 value = deletePassword,
 onValueChange = { deletePassword = it },
 modifier = Modifier.fillMaxWidth(),
 label = { Text("Пароль аккаунта") },
 singleLine = true,
 visualTransformation = PasswordVisualTransformation(),
 shape = RoundedCornerShape(14.dp),
 colors = OutlinedTextFieldDefaults.colors(
 focusedBorderColor = MaterialTheme.colorScheme.error,
 unfocusedBorderColor = MaterialTheme.colorScheme.outline,
 cursorColor = MaterialTheme.colorScheme.error
 )
 )
 Spacer(Modifier.height(6.dp))
 QuietButton(
 text = "Удалить аккаунт навсегда",
 onClick = { confirmDelete = true },
 modifier = Modifier.fillMaxWidth(),
 enabled = deletePassword.isNotEmpty() && !working
 )
 }
 Spacer(Modifier.height(12.dp))
 Text(
 text = "Underworld ID · Android " + BuildConfig.VERSION_NAME + " · без рекламы и трекеров",
 style = MaterialTheme.typography.bodySmall,
 color = MaterialTheme.colorScheme.onSurfaceVariant
 )
 }

 if (confirmDelete) {
 AlertDialog(
 onDismissRequest = { confirmDelete = false },
 title = { Text("Удалить аккаунт?") },
 text = {
 Text("Аккаунт и все сессии будут удалены. Это действие нельзя отменить.")
 },
 confirmButton = {
 TextButton(onClick = {
 confirmDelete = false
 onDeleteAccount(deletePassword)
 deletePassword = ""
 }) {
 Text("Удалить", color = MaterialTheme.colorScheme.error)
 }
 },
 dismissButton = {
 TextButton(onClick = { confirmDelete = false }) {
 Text("Отмена")
 }
 }
 )
 }

 if (confirmLogout) {
 AlertDialog(
 onDismissRequest = { confirmLogout = false },
 title = { Text("Выйти из аккаунта?") },
 text = {
 Text("Сессия на этом телефоне завершится. Лицензия и устройства останутся на сервере.")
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

@Composable
private fun LicenseBlock(
 license: License,
 onRelease: (String, Long, () -> Unit) -> Unit,
 onSetBlocked: (String, Long, Boolean, () -> Unit) -> Unit
) {
 Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
 Row(
 modifier = Modifier.fillMaxWidth(),
 verticalAlignment = Alignment.CenterVertically
 ) {
 Text(
 text = license.prefix + "···" + license.last4,
 style = MaterialTheme.typography.titleMedium,
 color = MaterialTheme.colorScheme.onSurface
 )
 Spacer(Modifier.weight(1f))
 StatusPill(
 text = license.status.uppercase(),
 color = if (license.status == "active") Lime else Warning
 )
 }
 Text(
 text = license.termDays.toString() + " дней · до " + formatPlanDate(license.expiresAt),
 style = MaterialTheme.typography.bodySmall,
 color = MaterialTheme.colorScheme.onSurfaceVariant
 )
 val activeDevices = license.devices.filter { it.active }
 if (activeDevices.isEmpty()) {
 Text(
 text = "Нет активных устройств. Активируйте лицензию на этом телефоне.",
 style = MaterialTheme.typography.bodySmall,
 color = MaterialTheme.colorScheme.onSurfaceVariant
 )
 }
 activeDevices.forEach { device ->
 val blocked = device.blockedAt != null
 Row(
 modifier = Modifier.fillMaxWidth(),
 verticalAlignment = Alignment.CenterVertically
 ) {
 Icon(Icons.Outlined.Devices, contentDescription = null, tint = Lime)
 Spacer(Modifier.width(8.dp))
 Column(modifier = Modifier.weight(1f)) {
 Text(
 text = device.label,
 style = MaterialTheme.typography.bodyMedium,
 color = MaterialTheme.colorScheme.onSurface
 )
 Text(
 text = if (blocked) "заблокировано" else "активно · " + device.id,
 style = MaterialTheme.typography.bodySmall,
 color = if (blocked) Warning else MaterialTheme.colorScheme.onSurfaceVariant
 )
 }
 TextButton(
 onClick = { onSetBlocked(license.id, device.id, !blocked) {} },
 enabled = license.status == "active"
 ) {
 Text(if (blocked) "Разблок." else "Блок")
 }
 TextButton(
 onClick = { onRelease(license.id, device.id) {} },
 enabled = license.status == "active"
 ) {
 Text("Освободить")
 }
 }
 }
 }
}

private fun planSource(subscription: Subscription?): String = when (subscription?.source) {
 "trial" -> "Пробный Pro · 7 дней"
 "paid" -> "Подписка активна"
 else -> "Бесплатный доступ"
}

private fun featureLabel(id: String): String = when (id) {
 "core" -> "Базовые инструменты и WARP"
 "zapret" -> "Zapret и Telegram WS"
 "diagnostics-basic" -> "Диагностика сети"
 "games-catalog" -> "Каталог игр и RTT"
 "warp-auto" -> "Автовыбор WARP-региона"
 "diagnostics-export" -> "Экспорт диагностики"
 "profiles-sync" -> "Синхронизация профилей"
 "diagnostics-history" -> "История проверок"
 "games-route" -> "Игровые маршруты"
 "games-ping" -> "Приоритетная игровая диагностика"
 "multi-device" -> "Несколько устройств"
 "priority-support" -> "Приоритетная поддержка"
 "early-access" -> "Ранний доступ"
 else -> id
}

private fun formatPlanDate(value: String?): String {
 if (value.isNullOrBlank()) return "бессрочно"
 return runCatching {
 val date = java.time.OffsetDateTime.parse(value)
 date.format(java.time.format.DateTimeFormatter.ofPattern("dd.MM.yyyy"))
 }.getOrElse {
 val plain = value.take(10)
 if (plain.length == 10) plain.substring(8) + "." + plain.substring(5, 7) + "." + plain.substring(0, 4) else value
 }
}
