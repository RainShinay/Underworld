package app.underworld.mobile.data

import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable

@Serializable
data class Account(
    val id: String,
    val email: String,
    val name: String? = null,
    val plan: String? = null,
    val planExpiresAt: String? = null,
 val subscription: Subscription? = null,
 val features: List<String> = emptyList(),
 val telemetryOptIn: Boolean = false,
 val trialAvailable: Boolean = false,
    val createdAt: String? = null
)

@Serializable
data class AuthResponse(
    val token: String? = null,
    val expiresAt: String? = null,
    val account: Account? = null
)

@Serializable
data class Subscription(
 val plan: String = "free",
 val status: String = "free",
 val source: String = "free",
 val expiresAt: String? = null,
 val seats: Int = 1,
 val features: List<String> = emptyList(),
 val renewsAutomatically: Boolean = false,
 val manageUrl: String? = null
) {
 val active: Boolean get() = status == "active"
}

@Serializable
data class DeviceAuthStart(
 val deviceCode: String,
 val userCode: String,
 val verificationUri: String? = null,
 val verificationUriComplete: String? = null,
 val expiresIn: Int = 600,
 val interval: Int = 3
)

@Serializable
data class DeviceAuthPoll(
 val status: String? = null,
 val token: String? = null,
 val expiresAt: String? = null,
 val account: Account? = null,
 val interval: Int? = null
)

@Serializable
data class Game(
 val id: String,
 val name: String,
 val genre: String = "",
 val accent: String? = null
)

@Serializable
data class GameRoute(
 val id: String,
 val label: String,
 val status: String = "planned",
 val note: String? = null
)

@Serializable
data class GameCatalog(
 val games: List<Game> = emptyList(),
 val routes: List<GameRoute> = emptyList(),
 val note: String? = null
)

@Serializable
data class GamePing(
 val gameId: String,
 val reachable: Boolean = false,
 val latencyMs: Int? = null,
 val jitterMs: Int? = null,
 val target: String? = null,
 val measuredAt: String? = null
)

@Serializable
data class MeResponse(val account: Account)

/** Удаление аккаунта: сервер сверяет пароль, поэтому его присылают заново. */
@Serializable
data class DeleteAccountRequest(val password: String)

/** Смена пароля: сервер сверяет текущий и закрывает остальные сессии. */
@Serializable
data class ChangePasswordRequest(val currentPassword: String, val newPassword: String)

@Serializable
data class LicenseListResponse(val licenses: List<License> = emptyList())

@Serializable
data class License(
    val id: String,
    val prefix: String = "",
    val last4: String = "",
    val productId: String? = null,
    val termDays: Int = 0,
    val maxActivations: Int = 1,
    val activations: Int = 0,
    val features: List<String> = emptyList(),
    val status: String = "active",
    val issuedAt: String? = null,
    val expiresAt: String = "",
    val revokedAt: String? = null,
    val devices: List<Device> = emptyList()
) {
    val keyMask: String
        get() = if (prefix.isNotBlank() && last4.isNotBlank()) "$prefix…$last4" else "$prefix$last4"
}

@Serializable
data class Device(
    val id: Long,
    val label: String = "Устройство",
    val activatedAt: String? = null,
    val lastSeenAt: String? = null,
    val deactivatedAt: String? = null,
    val blockedAt: String? = null,
    val blockedReason: String? = null,
    val active: Boolean = false
)

@Serializable
data class LicenseResponse(val license: License)

@Serializable
data class ActivateResponse(
    val license: String? = null,
    val key: License? = null,
    val expiresAt: String? = null
)

@Serializable
data class HealthResponse(
    val ok: Boolean? = null,
    val service: String? = null,
    val version: String? = null,
    val uptime: Long? = null
)

@Serializable
data class ErrorBody(
    val code: String? = null,
    val message: String? = null
)

@Serializable
data class ErrorEnvelope(val error: ErrorBody? = null)

@Serializable
data class LoginRequest(val email: String, val password: String)

@Serializable
data class RegisterRequest(
    val email: String,
    val password: String,
    val name: String,
    val acceptTerms: Boolean
)

@Serializable
data class ClaimRequest(val key: String)

@Serializable
data class ActivateRequest(
    val key: String,
    val deviceId: String,
    @SerialName("deviceLabel") val deviceLabel: String
)

@Serializable
data class BlockRequest(val blocked: Boolean)

@Serializable
data class DeviceStartRequest(
 val deviceId: String,
 val deviceLabel: String
)

@Serializable
data class DevicePollRequest(val deviceCode: String)

@Serializable
data class PrivacyRequest(val telemetry: Boolean)

@Serializable
data class PrivacyResponse(val account: Account)

@Serializable
data class GamePingRequest(val gameId: String)
