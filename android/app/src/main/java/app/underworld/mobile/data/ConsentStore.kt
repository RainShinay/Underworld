package app.underworld.mobile.data

import android.content.Context

/**
 * Anonymous diagnostics is opt-in. The decision is stored in plain preferences:
 * it contains no identifier, only "allowed" / "declined" and the policy version.
 */
class ConsentStore(context: Context) {
 private val prefs = context.applicationContext.getSharedPreferences(FILE, Context.MODE_PRIVATE)

 /** null means the person has not made a choice yet. */
 fun read(): Boolean? {
 if (prefs.getString(KEY_VERSION, null) != VERSION) return null
 return when (prefs.getString(KEY_CHOICE, null)) {
 "allowed" -> true
 "declined" -> false
 else -> null
 }
 }

 fun save(allowed: Boolean) {
 prefs.edit()
 .putString(KEY_VERSION, VERSION)
 .putString(KEY_CHOICE, if (allowed) "allowed" else "declined")
 .apply()
 }

 companion object {
 const val VERSION = "2026-12"
 private const val FILE = "underworld_consent"
 private const val KEY_VERSION = "policy_version"
 private const val KEY_CHOICE = "telemetry_choice"
 }
}
