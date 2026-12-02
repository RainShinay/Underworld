package app.underworld.mobile.net

import android.content.Context
import android.content.SharedPreferences
import androidx.security.crypto.EncryptedSharedPreferences
import androidx.security.crypto.MasterKey
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json

/**
 * WARP identities are account material: keep them encrypted and never write the
 * private key or the registration token to logs.
 */
class WarpStore(context: Context) {
    private val appContext = context.applicationContext
    private var memoryProfile: WarpProfile? = null

    private val prefs: SharedPreferences? = runCatching {
        val key = MasterKey.Builder(appContext)
            .setKeyScheme(MasterKey.KeyScheme.AES256_GCM)
            .build()
        EncryptedSharedPreferences.create(
            appContext,
            FILE_NAME,
            key,
            EncryptedSharedPreferences.PrefKeyEncryptionScheme.AES256_SIV,
            EncryptedSharedPreferences.PrefValueEncryptionScheme.AES256_GCM
        )
    }.getOrNull()

    fun load(): WarpProfile? {
        memoryProfile?.let { return it }
        val raw = prefs?.getString(KEY_PROFILE, null) ?: return null
        return runCatching { json.decodeFromString<WarpProfile>(raw) }
            .getOrNull()
            ?.also { memoryProfile = it }
    }

    fun save(profile: WarpProfile) {
        memoryProfile = profile
        val raw = json.encodeToString(profile)
        prefs?.edit()?.putString(KEY_PROFILE, raw)?.apply()
    }

    fun clear() {
        memoryProfile = null
        prefs?.edit()?.remove(KEY_PROFILE)?.apply()
    }

    private companion object {
        const val FILE_NAME = "underworld_warp"
        const val KEY_PROFILE = "profile"
        val json = Json { ignoreUnknownKeys = true }
    }
}
