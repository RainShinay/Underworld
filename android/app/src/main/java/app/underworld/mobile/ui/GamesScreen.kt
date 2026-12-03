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
import androidx.compose.material.icons.outlined.Bolt
import androidx.compose.material.icons.outlined.Public
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import app.underworld.mobile.data.Account
import app.underworld.mobile.data.Game
import app.underworld.mobile.data.GamePing
import app.underworld.mobile.data.GameRoute
import app.underworld.mobile.ui.components.Panel
import app.underworld.mobile.ui.components.PrimaryButton
import app.underworld.mobile.ui.components.QuietButton
import app.underworld.mobile.ui.components.ScreenHeader
import app.underworld.mobile.ui.components.SectionLabel
import app.underworld.mobile.ui.components.StatusPill
import app.underworld.mobile.ui.components.ValueRow
import app.underworld.mobile.ui.theme.Lime
import app.underworld.mobile.ui.theme.Warning
import java.time.OffsetDateTime
import java.time.format.DateTimeFormatter

@Composable
fun GamesScreen(
 account: Account?,
 games: List<Game>,
 routes: List<GameRoute>,
 loading: Boolean,
 ping: GamePing?,
 pinging: Boolean,
 error: String?,
 onLoad: () -> Unit,
 onPing: (String) -> Unit,
 onOpenAccount: () -> Unit
) {
 var selected by rememberSaveable { mutableStateOf<String?>(null) }
 LaunchedEffect(games) {
 if (selected == null) selected = games.firstOrNull()?.id
 }
 val active = games.firstOrNull { it.id == selected } ?: games.firstOrNull()
 val isPro = account?.subscription?.active == true || account?.plan == "pro"
 val healthColor = if (ping?.reachable == true) Lime else Warning

 Column(
 modifier = Modifier
 .fillMaxSize()
 .background(MaterialTheme.colorScheme.background)
 .windowInsetsPadding(WindowInsets.safeDrawing)
 .verticalScroll(rememberScrollState())
 .padding(horizontal = 20.dp, vertical = 18.dp)
 ) {
 ScreenHeader(
 kicker = "ИГРЫ",
 title = "Маршрут до сервера",
 subtitle = "Честная проверка задержки до игровых площадок. Без обещаний «-200 ms»."
 )
 Spacer(Modifier.height(16.dp))
 Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
 StatusPill(text = "РАННИЙ ДОСТУП", color = Lime)
 StatusPill(text = "TCP RTT", color = MaterialTheme.colorScheme.onSurfaceVariant)
 }
 Spacer(Modifier.height(16.dp))

 Panel {
 Row(verticalAlignment = Alignment.CenterVertically) {
 Icon(Icons.Outlined.Bolt, contentDescription = null, tint = Lime)
 Spacer(Modifier.width(10.dp))
 Column {
 Text(
 text = "Что делает проверка",
 style = MaterialTheme.typography.titleMedium,
 color = MaterialTheme.colorScheme.onSurface
 )
 Text(
 text = "Приложение открывает TCP-соединение с публичным адресом игры и замеряет время ответа. Это ориентир по сети, а не ускорение трафика.",
 style = MaterialTheme.typography.bodySmall,
 color = MaterialTheme.colorScheme.onSurfaceVariant
 )
 }
 }
 Text(
 text = "Маршрутизация и туннель для игр пока в разработке. Обещать готовый игровой ускоритель раньше времени не будем.",
 style = MaterialTheme.typography.bodySmall,
 color = Warning
 )
 }

 Spacer(Modifier.height(18.dp))
 SectionLabel("ВЫБЕРИТЕ ИГРУ")
 Spacer(Modifier.height(10.dp))
 if (loading && games.isEmpty()) {
 Text(
 text = "Загружаем каталог…",
 style = MaterialTheme.typography.bodyMedium,
 color = MaterialTheme.colorScheme.onSurfaceVariant
 )
 } else if (games.isEmpty()) {
 Panel {
 Text(
 text = "Каталог недоступен",
 style = MaterialTheme.typography.titleMedium,
 color = MaterialTheme.colorScheme.onSurface
 )
 Text(
 text = "Проверьте адрес API и подключение. Каталог приходит с сервера, поэтому без него список игр пуст.",
 style = MaterialTheme.typography.bodySmall,
 color = MaterialTheme.colorScheme.onSurfaceVariant
 )
 QuietButton(text = "Повторить", onClick = onLoad, modifier = Modifier.fillMaxWidth())
 }
 } else {
 games.chunked(2).forEach { rowGames ->
 Row(
 modifier = Modifier.fillMaxWidth(),
 horizontalArrangement = Arrangement.spacedBy(10.dp)
 ) {
 rowGames.forEach { game ->
 GameTile(
 game = game,
 selected = game.id == active?.id,
 onClick = { selected = game.id },
 modifier = Modifier.weight(1f)
 )
 }
 if (rowGames.size == 1) Spacer(Modifier.weight(1f))
 }
 Spacer(Modifier.height(10.dp))
 }
 }

 Spacer(Modifier.height(8.dp))
 PrimaryButton(
 text = if (pinging) "Проверяем…" else "Проверить маршрут",
 onClick = { active?.let { onPing(it.id) } },
 enabled = active != null && !pinging,
 loading = pinging
 )

 if (ping != null) {
 Spacer(Modifier.height(14.dp))
 Panel {
 Row(
 modifier = Modifier.fillMaxWidth(),
 verticalAlignment = Alignment.CenterVertically
 ) {
 StatusPill(
 text = if (ping.reachable) "ДОСТУПНО" else "НЕТ ОТВЕТА",
 color = healthColor
 )
 Spacer(Modifier.weight(1f))
 Text(
 text = ping.measuredAt.let(::formatTime),
 style = MaterialTheme.typography.bodySmall,
 color = MaterialTheme.colorScheme.onSurfaceVariant
 )
 }
 Text(
 text = ping.latencyMs?.let { it.toString() + " ms" } ?: "—",
 fontSize = 34.sp,
 fontWeight = FontWeight.Bold,
 color = healthColor
 )
 ValueRow("Джиттер", ping.jitterMs?.let { it.toString() + " ms" } ?: "—")
 ValueRow("Точка замера", ping.target ?: "—")
 Text(
 text = if (ping.reachable) {
 "Это сетевая задержка до публичного адреса. Игровой маршрут Underworld появится позже."
 } else {
 "Сервер не получил ответ. Игра может блокировать ICMP/TCP или адрес изменился."
 },
 style = MaterialTheme.typography.bodySmall,
 color = MaterialTheme.colorScheme.onSurfaceVariant
 )
 }
 }

 if (error != null) {
 Spacer(Modifier.height(10.dp))
 Text(
 text = error,
 style = MaterialTheme.typography.bodySmall,
 color = MaterialTheme.colorScheme.error
 )
 }

 Spacer(Modifier.height(18.dp))
 SectionLabel("МАРШРУТЫ")
 Spacer(Modifier.height(10.dp))
 Panel {
 Row(verticalAlignment = Alignment.CenterVertically) {
 Icon(Icons.Outlined.Public, contentDescription = null, tint = Lime)
 Spacer(Modifier.width(10.dp))
 Column {
 Text(
 text = if (isPro) "Pro: ранний доступ" else "Игровые маршруты — Pro",
 style = MaterialTheme.typography.titleMedium,
 color = MaterialTheme.colorScheme.onSurface
 )
 Text(
 text = if (isPro) {
 "Выберите игру и проверьте задержку. Автоматический подбор маршрута включим после тестов."
 } else {
 "Проверка задержки доступна всем. Профили маршрутов, приоритетная диагностика и несколько устройств — в Pro."
 },
 style = MaterialTheme.typography.bodySmall,
 color = MaterialTheme.colorScheme.onSurfaceVariant
 )
 }
 }
 routes.take(4).forEach { route ->
 Row(
 modifier = Modifier.fillMaxWidth(),
 horizontalArrangement = Arrangement.SpaceBetween,
 verticalAlignment = Alignment.CenterVertically
 ) {
 Text(
 text = route.label,
 style = MaterialTheme.typography.bodyMedium,
 color = MaterialTheme.colorScheme.onSurface
 )
 StatusPill(
 text = if (route.status == "planned") "СКОРО" else route.status.uppercase(),
 color = if (route.status == "planned") MaterialTheme.colorScheme.onSurfaceVariant else Lime
 )
 }
 }
 if (!isPro) {
 QuietButton(
 text = "Посмотреть Pro",
 onClick = onOpenAccount,
 modifier = Modifier.fillMaxWidth()
 )
 }
 }
 Spacer(Modifier.height(18.dp))
 Text(
 text = "Замеры выполняет сервер Underworld, а не телефон. Результат зависит от региона сервера.",
 style = MaterialTheme.typography.bodySmall,
 color = MaterialTheme.colorScheme.onSurfaceVariant
 )
 }
}

@Composable
private fun GameTile(
 game: Game,
 selected: Boolean,
 onClick: () -> Unit,
 modifier: Modifier = Modifier
) {
 val accent = parseColor(game.accent) ?: Lime
 Surface(
 onClick = onClick,
 modifier = modifier.heightIn(min = 88.dp),
 shape = RoundedCornerShape(18.dp),
 color = if (selected) accent.copy(alpha = 0.16f) else MaterialTheme.colorScheme.surface,
 border = androidx.compose.foundation.BorderStroke(
 1.dp,
 if (selected) accent.copy(alpha = 0.65f) else MaterialTheme.colorScheme.outline
 )
 ) {
 Column(modifier = Modifier.padding(14.dp)) {
 Text(
 text = game.name,
 style = MaterialTheme.typography.titleMedium,
 color = MaterialTheme.colorScheme.onSurface
 )
 Spacer(Modifier.height(4.dp))
 Text(
 text = game.genre,
 style = MaterialTheme.typography.bodySmall,
 color = if (selected) accent else MaterialTheme.colorScheme.onSurfaceVariant
 )
 }
 }
}

private fun parseColor(value: String?): Color? {
 if (value.isNullOrBlank()) return null
 return runCatching {
 val hex = value.removePrefix("#")
 if (hex.length != 6) return null
 Color(android.graphics.Color.parseColor("#" + hex))
 }.getOrNull()
}

private fun formatTime(value: String?): String {
 if (value.isNullOrBlank()) return "только что"
 return runCatching {
 OffsetDateTime.parse(value).format(DateTimeFormatter.ofPattern("HH:mm"))
 }.getOrDefault("только что")
}
