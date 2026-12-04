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
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Shield
import androidx.compose.material.icons.outlined.VisibilityOff
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalUriHandler
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import app.underworld.mobile.BuildConfig
import app.underworld.mobile.ui.components.BrandLockup
import app.underworld.mobile.ui.components.Panel
import app.underworld.mobile.ui.components.PrimaryButton
import app.underworld.mobile.ui.components.QuietButton
import app.underworld.mobile.ui.components.SectionLabel
import app.underworld.mobile.ui.components.StatusPill
import app.underworld.mobile.ui.theme.Lime

@Composable
fun ConsentScreen(
 onAllow: () -> Unit,
 onDecline: () -> Unit
) {
 val uri = LocalUriHandler.current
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
 Column(modifier = Modifier.fillMaxWidth().widthIn(max = 520.dp)) {
 BrandLockup()
 Spacer(Modifier.height(34.dp))
 SectionLabel("ПЕРВЫЙ ЗАПУСК")
 Spacer(Modifier.height(10.dp))
 Text(
 text = "Данные\nпринадлежат вам",
 style = MaterialTheme.typography.displaySmall,
 color = MaterialTheme.colorScheme.onBackground
 )
 Spacer(Modifier.height(14.dp))
 Text(
 text = "Underworld может отправлять анонимную диагностику, чтобы мы видели ошибки и улучшали приложение. Это необязательно и не влияет на работу.",
 style = MaterialTheme.typography.bodyMedium,
 color = MaterialTheme.colorScheme.onSurfaceVariant
 )

 Spacer(Modifier.height(24.dp))
 Panel {
 Row(verticalAlignment = Alignment.CenterVertically) {
 Icon(
 imageVector = Icons.Outlined.Shield,
 contentDescription = null,
 tint = Lime
 )
 Spacer(Modifier.width(10.dp))
 Column(modifier = Modifier.padding(start = 10.dp)) {
 Text(
 text = "Что отправляется",
 style = MaterialTheme.typography.titleMedium,
 color = MaterialTheme.colorScheme.onSurface
 )
 Text(
 text = "Версия приложения, ОС, тип события и технические коды ошибок.",
 style = MaterialTheme.typography.bodySmall,
 color = MaterialTheme.colorScheme.onSurfaceVariant
 )
 }
 }
 Row(verticalAlignment = Alignment.Top) {
 Icon(
 imageVector = Icons.Outlined.VisibilityOff,
 contentDescription = null,
 tint = Lime
 )
 Column(modifier = Modifier.padding(start = 10.dp)) {
 Text(
 text = "Что не отправляется",
 style = MaterialTheme.typography.titleMedium,
 color = MaterialTheme.colorScheme.onSurface
 )
 Text(
 text = "E-mail, пароли, лицензионные ключи, IP-адрес, история и содержимое трафика.",
 style = MaterialTheme.typography.bodySmall,
 color = MaterialTheme.colorScheme.onSurfaceVariant
 )
 }
 }
 Row(verticalAlignment = Alignment.CenterVertically) {
 StatusPill(text = "МОЖНО ИЗМЕНИТЬ", color = Lime)
 Text(
 text = "в аккаунте",
 modifier = Modifier.padding(start = 10.dp),
 style = MaterialTheme.typography.bodySmall,
 color = MaterialTheme.colorScheme.onSurfaceVariant
 )
 }
 }

 Spacer(Modifier.height(22.dp))
 PrimaryButton(
 text = "Разрешить анонимную диагностику",
 onClick = onAllow
 )
 Spacer(Modifier.height(10.dp))
 QuietButton(
 text = "Только необходимое",
 onClick = onDecline,
 modifier = Modifier.fillMaxWidth()
 )
 Spacer(Modifier.height(16.dp))
 Row(
 modifier = Modifier.fillMaxWidth(),
 horizontalArrangement = Arrangement.Center,
 verticalAlignment = Alignment.CenterVertically
 ) {
 Text(
 text = "Подробнее —",
 style = MaterialTheme.typography.bodySmall,
 color = MaterialTheme.colorScheme.onSurfaceVariant
 )
 TextButton(onClick = {
 uri.openUri(BuildConfig.SITE_URL.ifBlank { "https://underworld-nu.vercel.app" }.trimEnd('/') + "/privacy")
 }) {
 Text(
 text = "политика конфиденциальности",
 style = MaterialTheme.typography.bodySmall,
 color = Lime,
 fontWeight = FontWeight.SemiBold
 )
 }
 }
 Text(
 text = "Приложение работает одинаково в обоих случаях.",
 modifier = Modifier.fillMaxWidth(),
 style = MaterialTheme.typography.bodySmall,
 color = MaterialTheme.colorScheme.onSurfaceVariant.copy(alpha = 0.65f),
 textAlign = androidx.compose.ui.text.style.TextAlign.Center
 )
 Spacer(Modifier.height(24.dp))
 }
 }
}
