package app.underworld.mobile.data

import android.content.Context
import android.content.SharedPreferences
import androidx.security.crypto.EncryptedSharedPreferences
import androidx.security.crypto.MasterKey

/**
 * Stores only the session token. The token is encrypted with an Android Keystore
 * key; if the keystore is unavailable, the token lives in memory for this process.
 */
class SessionStore(context: Context) {
    private val appContext = context.applicationContext
    private var memoryToken: String? = null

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

    fun token(): String? = prefs?.getString(KEY_TOKEN, null) ?: memoryToken

    fun save(token: String) {
        memoryToken = token
        prefs?.edit()?.putString(KEY_TOKEN, token)?.apply()
    }

    fun clear() {
        memoryToken = null
        prefs?.edit()?.remove(KEY_TOKEN)?.apply()
    }

    private companion object {
        const val FILE_NAME = "underworld_session"
        const val KEY_TOKEN = "token"
    }
}
