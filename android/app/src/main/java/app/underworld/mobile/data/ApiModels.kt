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
    val createdAt: String? = null
)

@Serializable
data class AuthResponse(
    val token: String? = null,
    val expiresAt: String? = null,
    val account: Account? = null
)

@Serializable
data class MeResponse(val account: Account)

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
