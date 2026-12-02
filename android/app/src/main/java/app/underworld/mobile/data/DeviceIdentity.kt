package app.underworld.mobile.data

import android.annotation.SuppressLint
import android.content.Context
import android.os.Build
import android.provider.Settings
import java.util.UUID

class DeviceIdentity(context: Context) {
    private val appContext = context.applicationContext
    private val prefs = appContext.getSharedPreferences("underworld_device", Context.MODE_PRIVATE)

    @SuppressLint("HardwareIds")
    fun id(): String {
        val androidId = Settings.Secure.getString(appContext.contentResolver, Settings.Secure.ANDROID_ID)
        if (!androidId.isNullOrBlank()) {
            val candidate = "android-$androidId"
            if (candidate.length in 16..128 && candidate.all { it.isLetterOrDigit() || it == '-' }) {
                return candidate
            }
        }
        prefs.getString(KEY_ID, null)?.let { return it }
        val generated = UUID.randomUUID().toString()
        prefs.edit().putString(KEY_ID, generated).apply()
        return generated
    }

    fun label(): String {
        val maker = Build.MANUFACTURER.orEmpty().trim()
        val model = Build.MODEL.orEmpty().trim()
        val raw = listOf(maker, model)
            .filter { it.isNotBlank() && !it.equals("unknown", ignoreCase = true) }
            .joinToString(" ")
            .ifBlank { "Android" }
        return raw.replaceFirstChar { it.titlecase() }.take(60)
    }

    private companion object {
        const val KEY_ID = "id"
    }
}
