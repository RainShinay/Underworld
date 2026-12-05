package app.underworld.mobile.ui

import android.content.Context
import androidx.annotation.StringRes
import app.underworld.mobile.R
import app.underworld.mobile.data.ApiException

enum class ErrorKind {
    NETWORK,
    AUTH,
    EMAIL_TAKEN,
    INVALID_CREDENTIALS,
    SAME_PASSWORD,
    INVALID_EMAIL,
    PASSWORD_SHORT,
    TERMS,
    KEY_NOT_FOUND,
    KEY_EXPIRED,
    KEY_REVOKED,
    LICENSE_CLAIMED,
    ACTIVATION_LIMIT,
    DEVICE_BLOCKED,
    INVALID_KEY,
    RATE_LIMITED,
    SERVER_CONFIG,
    GENERIC
}

fun kindForCode(raw: String?): ErrorKind = when (raw?.uppercase()) {
    "NETWORK", "TIMEOUT" -> ErrorKind.NETWORK
    "AUTH_REQUIRED", "INVALID_SESSION", "SESSION_EXPIRED", "UNAUTHORIZED" -> ErrorKind.AUTH
    "EMAIL_TAKEN" -> ErrorKind.EMAIL_TAKEN
    "INVALID_CREDENTIALS" -> ErrorKind.INVALID_CREDENTIALS
    "SAME_PASSWORD" -> ErrorKind.SAME_PASSWORD
    "INVALID_EMAIL" -> ErrorKind.INVALID_EMAIL
    "INVALID_PASSWORD", "WEAK_PASSWORD" -> ErrorKind.PASSWORD_SHORT
    "TERMS_REQUIRED" -> ErrorKind.TERMS
    "KEY_NOT_FOUND" -> ErrorKind.KEY_NOT_FOUND
    "KEY_EXPIRED" -> ErrorKind.KEY_EXPIRED
    "KEY_REVOKED" -> ErrorKind.KEY_REVOKED
    "LICENSE_ALREADY_CLAIMED" -> ErrorKind.LICENSE_CLAIMED
    "ACTIVATION_LIMIT" -> ErrorKind.ACTIVATION_LIMIT
    "DEVICE_BLOCKED" -> ErrorKind.DEVICE_BLOCKED
    "INVALID_KEY", "INVALID_DEVICE" -> ErrorKind.INVALID_KEY
    "RATE_LIMITED" -> ErrorKind.RATE_LIMITED
    "LICENSE_KEY_MISSING" -> ErrorKind.SERVER_CONFIG
    else -> ErrorKind.GENERIC
}

@StringRes
fun ErrorKind.messageRes(): Int = when (this) {
    ErrorKind.NETWORK -> R.string.error_network
    ErrorKind.AUTH -> R.string.error_auth
    ErrorKind.EMAIL_TAKEN -> R.string.error_email_taken
    ErrorKind.INVALID_CREDENTIALS -> R.string.error_invalid_credentials
    ErrorKind.SAME_PASSWORD -> R.string.error_same_password
    ErrorKind.INVALID_EMAIL -> R.string.error_invalid_email
    ErrorKind.PASSWORD_SHORT -> R.string.error_password_short
    ErrorKind.TERMS -> R.string.error_terms
    ErrorKind.KEY_NOT_FOUND -> R.string.error_key_not_found
    ErrorKind.KEY_EXPIRED -> R.string.error_key_expired
    ErrorKind.KEY_REVOKED -> R.string.error_key_revoked
    ErrorKind.LICENSE_CLAIMED -> R.string.error_license_claimed
    ErrorKind.ACTIVATION_LIMIT -> R.string.error_activation_limit
    ErrorKind.DEVICE_BLOCKED -> R.string.error_device_blocked
    ErrorKind.INVALID_KEY -> R.string.error_invalid_key
    ErrorKind.RATE_LIMITED -> R.string.error_rate_limited
    ErrorKind.SERVER_CONFIG -> R.string.error_server_config
    ErrorKind.GENERIC -> R.string.error_generic
}

fun Throwable.userText(context: Context): String {
    val code = (this as? ApiException)?.code
    return context.getString(kindForCode(code).messageRes())
}
