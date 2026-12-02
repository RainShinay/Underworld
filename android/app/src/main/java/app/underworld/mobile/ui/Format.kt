package app.underworld.mobile.ui

import java.time.Duration
import java.time.Instant
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import java.util.Locale

private val dayFormat = DateTimeFormatter.ofPattern("d MMMM yyyy", Locale("ru"))

fun formatDate(iso: String?): String? {
    if (iso.isNullOrBlank()) return null
    return runCatching {
        Instant.parse(iso).atZone(ZoneId.systemDefault()).format(dayFormat)
    }.getOrNull()
}

fun formatRelative(iso: String?): String? {
    if (iso.isNullOrBlank()) return null
    val instant = runCatching { Instant.parse(iso) }.getOrNull() ?: return null
    val minutes = Duration.between(instant, Instant.now()).toMinutes()
    return when {
        minutes < 2 -> "только что"
        minutes < 60 -> minutes.toString() + " мин назад"
        minutes < 24 * 60 -> (minutes / 60).toString() + " ч назад"
        minutes < 48 * 60 -> "вчера"
        minutes < 30L * 24 * 60 -> (minutes / (24 * 60)).toString() + " дн назад"
        else -> formatDate(iso)
    }
}

fun keyStatusLabel(status: String): String = when (status) {
    "active" -> "Активна"
    "expired" -> "Истекла"
    "revoked" -> "Отозвана"
    else -> status
}
