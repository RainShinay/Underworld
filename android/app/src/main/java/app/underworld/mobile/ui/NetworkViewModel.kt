package app.underworld.mobile.ui

import android.app.Application
import android.content.Context
import android.content.Intent
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import android.net.VpnService
import android.os.SystemClock
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import app.underworld.mobile.UnderworldApp
import app.underworld.mobile.net.WarpManager
import app.underworld.mobile.net.WarpStatus
import app.underworld.mobile.shizuku.PrivateDnsMode
import app.underworld.mobile.shizuku.ShizukuController
import app.underworld.mobile.shizuku.ShizukuState
import java.net.Inet4Address
import java.net.NetworkInterface
import java.util.concurrent.TimeUnit
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import okhttp3.OkHttpClient
import okhttp3.Request

data class NetworkInfo(
    val transport: String,
    val vpnActive: Boolean,
    val localIp: String?
)

data class ExitInfo(
    val ip: String,
    val colo: String,
    val warp: Boolean,
    val latencyMs: Long,
    val checkedAt: Long = System.currentTimeMillis()
)

data class NetworkState(
    val warp: WarpStatus = WarpStatus.Off,
    val info: NetworkInfo? = null,
    val exit: ExitInfo? = null,
    val checking: Boolean = false,
    val error: String? = null,
    val hasProfile: Boolean = false,
    val shizuku: ShizukuState = ShizukuState()
)

class NetworkViewModel(application: Application) : AndroidViewModel(application) {
    private val manager: WarpManager = (application as UnderworldApp).warp
    private val shizuku: ShizukuController = (application as UnderworldApp).shizuku
    private val _state = MutableStateFlow(NetworkState(hasProfile = manager.hasProfile()))
    val state: StateFlow<NetworkState> = _state.asStateFlow()

    private val traceClient = OkHttpClient.Builder()
        .connectTimeout(12, TimeUnit.SECONDS)
        .readTimeout(12, TimeUnit.SECONDS)
        .callTimeout(18, TimeUnit.SECONDS)
        .build()

    init {
        viewModelScope.launch {
            manager.status.collect { status ->
                _state.update { it.copy(warp = status, hasProfile = manager.hasProfile()) }
            }
        }
        viewModelScope.launch {
            shizuku.state.collect { shizukuState ->
                _state.update { it.copy(shizuku = shizukuState) }
            }
        }
        shizuku.refresh()
        refreshNetwork()
    }

    fun refreshNetwork() {
        viewModelScope.launch {
            val info = withContext(Dispatchers.IO) { readNetworkInfo() }
            _state.update { it.copy(info = info) }
        }
    }

    fun vpnPermissionIntent(): Intent? = runCatching {
        VpnService.prepare(getApplication())
    }.getOrNull()

    fun connect() {
        if (_state.value.warp is WarpStatus.Connecting || _state.value.warp is WarpStatus.On) return
        viewModelScope.launch {
            _state.update { it.copy(error = null, exit = null) }
            withContext(Dispatchers.IO) { manager.connect() }
            refreshNetwork()
            if (manager.status.value is WarpStatus.On) checkExit()
        }
    }

    fun disconnect() {
        viewModelScope.launch {
            withContext(Dispatchers.IO) { manager.disconnect() }
            _state.update { it.copy(exit = null) }
            refreshNetwork()
        }
    }

    fun onVpnPermissionDenied() {
        _state.update {
            it.copy(error = "Без разрешения Android VPN подключить нельзя.")
        }
    }

    fun checkExit() {
        if (_state.value.checking) return
        _state.update { it.copy(checking = true, error = null) }
        viewModelScope.launch {
            try {
                val result = withContext(Dispatchers.IO) { fetchExit() }
                _state.update { it.copy(checking = false, exit = result) }
            } catch (error: Exception) {
                _state.update {
                    it.copy(
                        checking = false,
                        exit = null,
                        error = "Не удалось проверить выход. Сеть или Cloudflare недоступны."
                    )
                }
            }
        }
    }

    fun resetProfile() {
        viewModelScope.launch {
            withContext(Dispatchers.IO) { manager.resetProfile() }
            _state.update { it.copy(exit = null, hasProfile = false, error = null) }
            refreshNetwork()
        }
    }

    fun clearError() {
        _state.update { it.copy(error = null) }
    }

    fun refreshShizuku() = shizuku.refresh()

    fun requestShizukuPermission() = shizuku.requestPermission()

    fun setPrivateDns(mode: PrivateDnsMode) {
        if (_state.value.shizuku.busy) return
        viewModelScope.launch {
            withContext(Dispatchers.IO) { shizuku.setPrivateDns(mode) }
        }
    }

    private fun readNetworkInfo(): NetworkInfo {
        val context = getApplication<Application>()
        val cm = context.getSystemService(Context.CONNECTIVITY_SERVICE) as ConnectivityManager
        val active = cm.activeNetwork
        val caps = active?.let { cm.getNetworkCapabilities(it) }
        val transport = when {
            caps == null -> "Нет сети"
            caps.hasTransport(NetworkCapabilities.TRANSPORT_WIFI) -> "Wi-Fi"
            caps.hasTransport(NetworkCapabilities.TRANSPORT_CELLULAR) -> "Мобильная сеть"
            caps.hasTransport(NetworkCapabilities.TRANSPORT_ETHERNET) -> "Ethernet"
            caps.hasTransport(NetworkCapabilities.TRANSPORT_VPN) -> "VPN"
            else -> "Другая сеть"
        }
        val vpnActive = runCatching {
            cm.allNetworks.any { network ->
                cm.getNetworkCapabilities(network)
                    ?.hasTransport(NetworkCapabilities.TRANSPORT_VPN) == true
            }
        }.getOrDefault(false)
        return NetworkInfo(
            transport = transport,
            vpnActive = vpnActive,
            localIp = localIpv4()
        )
    }

    private fun localIpv4(): String? = runCatching {
        NetworkInterface.getNetworkInterfaces()
            ?.asSequence()
            ?.filter { it.isUp && !it.isLoopback }
            ?.flatMap { it.inetAddresses.asSequence() }
            ?.filterIsInstance<Inet4Address>()
            ?.firstOrNull { !it.isLoopbackAddress && !it.isLinkLocalAddress }
            ?.hostAddress
    }.getOrNull()

    private fun fetchExit(): ExitInfo {
        val request = Request.Builder()
            .url("https://www.cloudflare.com/cdn-cgi/trace")
            .header("User-Agent", "Underworld-Android/0.1")
            .build()
        val started = SystemClock.elapsedRealtime()
        traceClient.newCall(request).execute().use { response ->
            if (!response.isSuccessful) throw IllegalStateException("HTTP " + response.code)
            val body = response.body?.string()
                ?: throw IllegalStateException("empty")
            val latency = SystemClock.elapsedRealtime() - started
            val values = body.lineSequence()
                .mapNotNull { line ->
                    val separator = line.indexOf('=')
                    if (separator <= 0) null
                    else line.substring(0, separator) to line.substring(separator + 1)
                }
                .toMap()
            val ip = values["ip"]?.takeIf { it.isNotBlank() }
                ?: throw IllegalStateException("no ip")
            return ExitInfo(
                ip = ip,
                colo = values["colo"]?.takeIf { it.isNotBlank() } ?: "—",
                warp = values["warp"] == "on",
                latencyMs = latency
            )
        }
    }
}
