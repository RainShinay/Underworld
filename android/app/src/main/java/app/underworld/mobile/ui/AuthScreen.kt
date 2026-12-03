package app.underworld.mobile.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.toggleable
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.OpenInBrowser
import androidx.compose.material.icons.outlined.Visibility
import androidx.compose.material.icons.outlined.VisibilityOff
import androidx.compose.material3.Checkbox
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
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
import androidx.compose.ui.focus.FocusDirection
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.platform.LocalUriHandler
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import app.underworld.mobile.R
import app.underworld.mobile.ui.components.BrandLockup
import app.underworld.mobile.ui.components.Panel
import app.underworld.mobile.ui.components.PrimaryButton
import app.underworld.mobile.ui.components.QuietButton
import app.underworld.mobile.ui.components.SectionLabel
import app.underworld.mobile.ui.components.StatusPill
import app.underworld.mobile.ui.theme.Lime
import app.underworld.mobile.ui.theme.Warning

@Composable
fun AuthScreen(
 state: AppState,
 apiConfigured: Boolean,
 onSignIn: (String, String) -> Unit,
 onRegister: (String, String, String, Boolean) -> Unit,
 onStartBrowserSignIn: () -> Unit,
 onCheckBrowserSignIn: () -> Unit,
 onCancelBrowserSignIn: () -> Unit
) {
 var register by rememberSaveable { mutableStateOf(false) }
 var email by rememberSaveable { mutableStateOf("") }
 var name by rememberSaveable { mutableStateOf("") }
 var password by remember { mutableStateOf("") }
 var accepted by rememberSaveable { mutableStateOf(false) }
 var visible by remember { mutableStateOf(false) }
 val focus = LocalFocusManager.current
 val uri = LocalUriHandler.current

 fun submit() {
 if (state.working) return
 focus.clearFocus()
 if (register) {
 onRegister(email, password, name, accepted)
 } else {
 onSignIn(email, password)
 }
 }

 Column(
 modifier = Modifier
 .fillMaxSize()
 .background(MaterialTheme.colorScheme.background)
 .windowInsetsPadding(WindowInsets.safeDrawing)
 .imePadding()
 .verticalScroll(rememberScrollState())
 .padding(horizontal = 22.dp, vertical = 20.dp),
 horizontalAlignment = Alignment.CenterHorizontally
 ) {
 Column(modifier = Modifier.fillMaxWidth().widthIn(max = 480.dp)) {
 BrandLockup()
 Spacer(Modifier.height(40.dp))
 SectionLabel("АККАУНТ И ЛИЦЕНЗИИ")
 Spacer(Modifier.height(10.dp))
 Text(
 text = if (register) "Новый аккаунт" else "С возвращением",
 style = MaterialTheme.typography.displaySmall,
 color = MaterialTheme.colorScheme.onBackground
 )
 Spacer(Modifier.height(10.dp))
 Text(
 text = "Один аккаунт для Windows и Android. Ключи, сроки и устройства всегда под рукой.",
 style = MaterialTheme.typography.bodyMedium,
 color = MaterialTheme.colorScheme.onSurfaceVariant
 )
 Spacer(Modifier.height(24.dp))

 if (!apiConfigured) {
 Panel {
 StatusPill(
 text = "НЕ НАСТРОЕНО",
 color = Warning
 )
 Text(
 text = "Сервер не настроен",
 style = MaterialTheme.typography.titleLarge,
 color = MaterialTheme.colorScheme.onSurface
 )
 Text(
 text = "Это тестовая сборка без адреса API. Вход и лицензии недоступны, пока сборка не получит адрес сервера.",
 style = MaterialTheme.typography.bodyMedium,
 color = MaterialTheme.colorScheme.onSurfaceVariant
 )
 Text(
 text = "Сборка: -Punderworld.apiUrl=https://…",
 style = MaterialTheme.typography.bodySmall,
 color = MaterialTheme.colorScheme.onSurfaceVariant
 )
 }
 Spacer(Modifier.height(20.dp))
 } else {
 Panel {
 Field(
 value = email,
 onValueChange = { email = it },
 label = "E-mail",
 keyboardType = KeyboardType.Email,
 imeAction = ImeAction.Next,
 onNext = { focus.moveFocus(FocusDirection.Down) }
 )
 if (register) {
 Field(
 value = name,
 onValueChange = { name = it },
 label = "Имя (необязательно)",
 keyboardType = KeyboardType.Text,
 imeAction = ImeAction.Next,
 onNext = { focus.moveFocus(FocusDirection.Down) }
 )
 }
 OutlinedTextField(
 value = password,
 onValueChange = { password = it },
 modifier = Modifier.fillMaxWidth(),
 label = { Text("Пароль") },
 singleLine = true,
 shape = RoundedCornerShape(14.dp),
 visualTransformation = if (visible) {
 VisualTransformation.None
 } else {
 PasswordVisualTransformation()
 },
 trailingIcon = {
 IconButton(onClick = { visible = !visible }) {
 Icon(
 imageVector = if (visible) {
 Icons.Outlined.VisibilityOff
 } else {
 Icons.Outlined.Visibility
 },
 contentDescription = if (visible) "Скрыть" else "Показать"
 )
 }
 },
 keyboardOptions = KeyboardOptions(
 keyboardType = KeyboardType.Password,
 imeAction = ImeAction.Done
 ),
 keyboardActions = KeyboardActions(onDone = { submit() }),
 colors = fieldColors()
 )
 if (register) {
 Row(
 modifier = Modifier
 .fillMaxWidth()
 .heightIn(min = 48.dp)
 .toggleable(
 value = accepted,
 onValueChange = { accepted = it }
 ),
 verticalAlignment = Alignment.CenterVertically
 ) {
 Checkbox(
 checked = accepted,
 onCheckedChange = null
 )
 Text(
 text = "Принимаю условия использования и политику конфиденциальности",
 modifier = Modifier.padding(start = 4.dp),
 style = MaterialTheme.typography.bodySmall,
 color = MaterialTheme.colorScheme.onSurfaceVariant
 )
 }
 }
 if (state.error != null) {
 Text(
 text = state.error,
 style = MaterialTheme.typography.bodySmall,
 color = MaterialTheme.colorScheme.error
 )
 }
 PrimaryButton(
 text = if (register) "Создать аккаунт" else "Войти",
 onClick = { submit() },
 enabled = email.isNotBlank() &&
 password.isNotBlank() &&
 (!register || accepted),
 loading = state.working
 )
 TextButton(
 onClick = {
 register = !register
 focus.clearFocus()
 },
 modifier = Modifier.heightIn(min = 48.dp)
 ) {
 Text(
 text = if (register) {
 "Уже есть аккаунт? Войти"
 } else {
 "Нет аккаунта? Создать"
 },
 style = MaterialTheme.typography.labelLarge,
 color = MaterialTheme.colorScheme.primary
 )
 }
 }

 Spacer(Modifier.height(18.dp))
 if (state.deviceAuth == null) {
 QuietButton(
 text = if (state.deviceAuthChecking) "Открываем браузер…" else "Войти через браузер",
 onClick = onStartBrowserSignIn,
 modifier = Modifier.fillMaxWidth(),
 enabled = !state.working && !state.deviceAuthChecking
 )
 Spacer(Modifier.height(8.dp))
 Text(
 text = "Без пароля: подтвердите вход на странице аккаунта — приложение получит сессию автоматически.",
 style = MaterialTheme.typography.bodySmall,
 color = MaterialTheme.colorScheme.onSurfaceVariant
 )
 } else {
 Panel {
 val flow = requireNotNull(state.deviceAuth)
 val entry = flow.verificationUriComplete ?: flow.verificationUri
 Row(
 modifier = Modifier.fillMaxWidth(),
 verticalAlignment = Alignment.CenterVertically
 ) {
 StatusPill(text = "ВХОД ЧЕРЕЗ БРАУЗЕР", color = Lime)
 Spacer(Modifier.weight(1f))
 Icon(
 imageVector = Icons.Outlined.OpenInBrowser,
 contentDescription = null,
 tint = Lime
 )
 }
 Text(
 text = "Код подтверждения",
 style = MaterialTheme.typography.bodySmall,
 color = MaterialTheme.colorScheme.onSurfaceVariant
 )
 Box(
 modifier = Modifier
 .fillMaxWidth()
 .background(MaterialTheme.colorScheme.background, RoundedCornerShape(14.dp))
 .padding(vertical = 14.dp),
 contentAlignment = Alignment.Center
 ) {
 Text(
 text = flow.userCode,
 fontSize = 28.sp,
 letterSpacing = 5.sp,
 color = Lime,
 style = MaterialTheme.typography.titleLarge
 )
 }
 Text(
 text = "Откройте " + (flow.verificationUri ?: "страницу аккаунта").replace("https://", "") +
 " и введите этот код. Пароль вводится на защищённой странице, не в приложении.",
 style = MaterialTheme.typography.bodySmall,
 color = MaterialTheme.colorScheme.onSurfaceVariant
 )
 val deviceError = state.deviceAuthError
 if (deviceError != null) {
 Text(
 text = deviceError,
 style = MaterialTheme.typography.bodySmall,
 color = MaterialTheme.colorScheme.error
 )
 }
 PrimaryButton(
 text = "Открыть страницу входа",
 onClick = { entry?.let(uri::openUri) },
 enabled = !state.deviceAuthChecking && entry != null
 )
 Row(
 modifier = Modifier.fillMaxWidth(),
 horizontalArrangement = Arrangement.SpaceBetween,
 verticalAlignment = Alignment.CenterVertically
 ) {
 TextButton(
 onClick = onCheckBrowserSignIn,
 enabled = !state.deviceAuthChecking
 ) {
 if (state.deviceAuthChecking) {
 CircularProgressIndicator(
 modifier = Modifier.width(16.dp).height(16.dp),
 strokeWidth = 2.dp,
 color = Lime
 )
 Spacer(Modifier.width(8.dp))
 }
 Text("Я подтвердил", color = Lime)
 }
 TextButton(onClick = onCancelBrowserSignIn) {
 Text("Отмена", color = MaterialTheme.colorScheme.onSurfaceVariant)
 }
 }
 }
 }
 }

 Spacer(Modifier.height(24.dp))
 Text(
 text = "Underworld Pro · Android 0.1 · без рекламы и трекеров",
 style = MaterialTheme.typography.bodySmall,
 color = MaterialTheme.colorScheme.onSurfaceVariant
 )
 }
 }
}

@Composable
private fun Field(
 value: String,
 onValueChange: (String) -> Unit,
 label: String,
 keyboardType: KeyboardType,
 imeAction: ImeAction,
 onNext: () -> Unit
) {
 OutlinedTextField(
 value = value,
 onValueChange = onValueChange,
 modifier = Modifier.fillMaxWidth(),
 label = { Text(label) },
 singleLine = true,
 shape = RoundedCornerShape(14.dp),
 keyboardOptions = KeyboardOptions(
 keyboardType = keyboardType,
 imeAction = imeAction
 ),
 keyboardActions = KeyboardActions(onNext = { onNext() }),
 colors = fieldColors()
 )
}

@Composable
private fun fieldColors() = OutlinedTextFieldDefaults.colors(
 focusedBorderColor = MaterialTheme.colorScheme.primary,
 unfocusedBorderColor = MaterialTheme.colorScheme.outline,
 focusedLabelColor = MaterialTheme.colorScheme.primary,
 unfocusedLabelColor = MaterialTheme.colorScheme.onSurfaceVariant,
 cursorColor = MaterialTheme.colorScheme.primary,
 focusedTextColor = MaterialTheme.colorScheme.onSurface,
 unfocusedTextColor = MaterialTheme.colorScheme.onSurface,
 focusedContainerColor = Color.Transparent,
 unfocusedContainerColor = Color.Transparent
)
