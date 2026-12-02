package app.underworld.mobile.net

import kotlinx.serialization.Serializable

/**
 * A Cloudflare WARP device profile translated to a WireGuard configuration.
 * The private key is stored only in EncryptedSharedPreferences and is never logged.
 */
@Serializable
data class WarpProfile(
    val privateKey: String,
    val peerPublicKey: String,
    val addressV4: String,
    val addressV6: String? = null,
    val endpointHost: String,
    val endpointIp: String? = null,
    val endpointIpV6: String? = null,
    val endpointPort: Int = 2408,
    val endpointPorts: List<Int> = emptyList()
)
