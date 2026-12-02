package app.underworld.mobile.net

import android.content.Context
import com.wireguard.android.backend.BackendException
import com.wireguard.android.backend.GoBackend
import com.wireguard.android.backend.Tunnel
import com.wireguard.config.Config
import java.io.ByteArrayInputStream
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow

sealed interface WarpStatus {
    data object Off : WarpStatus
    data object Connecting : WarpStatus
    data class On(val since: Long = System.currentTimeMillis()) : WarpStatus
    data class Error(val message: String) : WarpStatus
}

/**
 * Owns the single WireGuard backend for this process. Android permits only one
 * active VPN; keeping the tunnel object here also prevents stale state after
 * Compose recreates a screen.
 */
class WarpManager(context: Context) {
    private val appContext = context.applicationContext
    private val store = WarpStore(appContext)
    private val api = WarpApi()
    private val backend: GoBackend by lazy { GoBackend(appContext) }
    private val _status = MutableStateFlow<WarpStatus>(WarpStatus.Off)
    val status: StateFlow<WarpStatus> = _status.asStateFlow()
    private val tunnel = WarpTunnel("underworld") { state ->
        if (state == Tunnel.State.DOWN && _status.value is WarpStatus.On) {
            _status.value = WarpStatus.Off
        }
    }

    suspend fun connect() {
        if (_status.value is WarpStatus.On || _status.value is WarpStatus.Connecting) return
        _status.value = WarpStatus.Connecting
        try {
            val profile = store.load() ?: api.register().also(store::save)
            var lastError: Exception? = null
            for (endpoint in endpointCandidates(profile)) {
                try {
                    backend.setState(tunnel, Tunnel.State.UP, buildConfig(profile, endpoint))
                    _status.value = WarpStatus.On()
                    return
                } catch (error: BackendException) {
                    if (error.reason == BackendException.Reason.VPN_NOT_AUTHORIZED) throw error
                    lastError = error
                    runCatching { backend.setState(tunnel, Tunnel.State.DOWN, null) }
                } catch (error: Exception) {
                    lastError = error
                    runCatching { backend.setState(tunnel, Tunnel.State.DOWN, null) }
                }
            }
            throw lastError ?: WarpException("WARP не принял ни один endpoint")
        } catch (error: Exception) {
            _status.value = WarpStatus.Error(friendlyError(error))
        }
    }

    fun disconnect() {
        runCatching { backend.setState(tunnel, Tunnel.State.DOWN, null) }
        _status.value = WarpStatus.Off
    }

    fun resetProfile() {
        disconnect()
        store.clear()
    }

    fun hasProfile(): Boolean = store.load() != null

    private fun endpointCandidates(profile: WarpProfile): List<String> {
        val hosts = listOfNotNull(
            profile.endpointIp,
            profile.endpointIpV6,
            profile.endpointHost,
            "162.159.192.1",
            "162.159.193.1"
        ).map { it.trim().trim('[', ']') }
            .filter { it.isNotBlank() }
            .distinct()
        val ports = (
            listOf(profile.endpointPort) +
                profile.endpointPorts +
                listOf(2408, 500, 1701, 4500)
            ).filter { it in 1..65535 }
            .distinct()
        return hosts.flatMap { host ->
            ports.map { port ->
                if (host.contains(':') && !host.startsWith("[")) "[$host]:$port"
                else "$host:$port"
            }
        }.distinct()
    }

    private fun buildConfig(profile: WarpProfile, endpoint: String): Config {
        val text = buildString {
            appendLine("[Interface]")
            appendLine("PrivateKey = " + profile.privateKey)
            appendLine("Address = " + profile.addressV4 + "/32")
            profile.addressV6?.takeIf { it.isNotBlank() }?.let {
                appendLine("Address = " + it + "/128")
            }
            appendLine("DNS = 1.1.1.1, 1.0.0.1")
            appendLine("MTU = 1280")
            appendLine()
            appendLine("[Peer]")
            appendLine("PublicKey = " + profile.peerPublicKey)
            appendLine("AllowedIPs = 0.0.0.0/0")
            profile.addressV6?.takeIf { it.isNotBlank() }?.let {
                appendLine("AllowedIPs = ::/0")
            }
            appendLine("Endpoint = " + endpoint)
            appendLine("PersistentKeepalive = 25")
        }
        return Config.parse(ByteArrayInputStream(text.toByteArray(Charsets.UTF_8)))
    }

    private fun friendlyError(error: Exception): String {
        if (error is BackendException) {
            return when (error.reason) {
                BackendException.Reason.VPN_NOT_AUTHORIZED ->
                    "Android не разрешил VPN. Нажмите «Подключить» и подтвердите запрос."
                BackendException.Reason.DNS_RESOLUTION_FAILURE ->
                    "Не удалось разрешить endpoint WARP. Проверьте DNS или сеть."
                BackendException.Reason.UNABLE_TO_START_VPN ->
                    "Android не запустил VPN-сервис. Попробуйте ещё раз."
                BackendException.Reason.TUN_CREATION_ERROR ->
                    "Не удалось создать VPN-интерфейс. Возможно, уже активен другой VPN."
                else -> "WireGuard не смог поднять туннель (" + error.reason.name + ")."
            }
        }
        return error.message?.takeIf { it.isNotBlank() } ?: "Не удалось подключить WARP."
    }
}

private class WarpTunnel(
    private val name: String,
    private val onChange: (Tunnel.State) -> Unit
) : Tunnel {
    override fun getName(): String = name
    override fun onStateChange(newState: Tunnel.State) = onChange(newState)
}
