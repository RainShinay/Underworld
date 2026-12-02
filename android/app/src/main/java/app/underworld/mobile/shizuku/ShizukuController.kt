package app.underworld.mobile.shizuku

import android.content.ComponentName
import android.content.Context
import android.content.ServiceConnection
import android.content.pm.PackageManager
import android.os.Build
import android.os.IBinder
import app.underworld.mobile.BuildConfig
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.withContext
import rikka.shizuku.Shizuku

enum class PrivateDnsMode(val operation: String, val label: String) {
    OFF("dns_off", "Выключен"),
    AUTO("dns_auto", "Автоматически"),
    CLOUDFLARE("dns_cloudflare", "Cloudflare 1.1.1.1")
}

data class ShizukuState(
    val installed: Boolean = false,
    val running: Boolean = false,
    val permission: Boolean = false,
    val connected: Boolean = false,
    val privateDns: String? = null,
    val busy: Boolean = false,
    val message: String? = null
)

/**
 * Optional privileged helper. Shizuku is never required for WARP; it only
 * exposes Android's Private DNS setting through a fixed shell allowlist.
 */
class ShizukuController(context: Context) {
    private val appContext = context.applicationContext
    private val _state = MutableStateFlow(ShizukuState())
    val state: StateFlow<ShizukuState> = _state.asStateFlow()

    private var service: IShizukuShell? = null
    private var bound = false
    private val args = Shizuku.UserServiceArgs(
        ComponentName(appContext, ShizukuShellService::class.java)
    )
        .daemon(false)
        .processNameSuffix("shell")
        .debuggable(BuildConfig.DEBUG)
        .version(BuildConfig.VERSION_CODE)

    private val connection = object : ServiceConnection {
        override fun onServiceConnected(name: ComponentName?, binder: IBinder?) {
            service = IShizukuShell.Stub.asInterface(binder)
            _state.update {
                it.copy(connected = service != null, message = null)
            }
            refreshPrivateDns()
        }

        override fun onServiceDisconnected(name: ComponentName?) {
            service = null
            bound = false
            _state.update { it.copy(connected = false, privateDns = null) }
        }
    }

    private val permissionListener = Shizuku.OnRequestPermissionResultListener { requestCode, grantResult ->
        if (requestCode == PERMISSION_REQUEST) {
            val granted = grantResult == PackageManager.PERMISSION_GRANTED
            _state.update {
                it.copy(
                    permission = granted,
                    message = if (granted) null else "Разрешение Shizuku не выдано."
                )
            }
            if (granted) bind()
        }
    }

    init {
        runCatching { Shizuku.addRequestPermissionResultListener(permissionListener) }
    }

    fun refresh() {
        val installed = isInstalled()
        val running = runCatching { Shizuku.pingBinder() }.getOrDefault(false)
        val permission = running && runCatching {
            Shizuku.isPreV11() || Shizuku.checkSelfPermission() == PackageManager.PERMISSION_GRANTED
        }.getOrDefault(false)
        _state.update {
            it.copy(
                installed = installed,
                running = running,
                permission = permission,
                connected = if (permission) it.connected else false
            )
        }
        if (running && permission) {
            if (!_state.value.connected) {
                if (bound) {
                    runCatching { Shizuku.unbindUserService(args, connection, true) }
                    bound = false
                    service = null
                }
                bind()
            }
        }
    }

    fun requestPermission() {
        if (!isInstalled()) {
            _state.update { it.copy(message = "Shizuku не установлен.") }
            return
        }
        if (!runCatching { Shizuku.pingBinder() }.getOrDefault(false)) {
            _state.update { it.copy(message = "Сначала запустите Shizuku.") }
            return
        }
        if (Shizuku.isPreV11()) {
            _state.update { it.copy(permission = true, message = null) }
            bind()
            return
        }
        runCatching { Shizuku.requestPermission(PERMISSION_REQUEST) }
            .onFailure { error ->
                _state.update { it.copy(message = "Shizuku: " + (error.message ?: "ошибка разрешения")) }
            }
    }

    suspend fun setPrivateDns(mode: PrivateDnsMode) {
        if (Build.VERSION.SDK_INT < 28) {
            _state.update { it.copy(message = "Private DNS появился в Android 9.") }
            return
        }
        val current = service
        if (current == null) {
            _state.update { it.copy(message = "Shizuku ещё не подключён.") }
            return
        }
        _state.update { it.copy(busy = true, message = null) }
        try {
            withContext(Dispatchers.IO) { current.run(mode.operation) }
            _state.update { it.copy(busy = false) }
            refreshPrivateDns()
        } catch (error: Exception) {
            _state.update {
                it.copy(
                    busy = false,
                    message = "Private DNS не изменён: " + (error.message ?: "ошибка shell")
                )
            }
        }
    }

    private fun refreshPrivateDns() {
        val current = service ?: return
        Thread {
            try {
                val raw = current.run("dns_get")
                val lines = raw.lineSequence().map { it.trim() }.toList()
                val mode = lines.getOrNull(0).orEmpty()
                val specifier = lines.getOrNull(1)?.takeUnless { it == "null" }.orEmpty()
                val label = when (mode) {
                    "off" -> "Выключен"
                    "opportunistic" -> "Автоматически"
                    "hostname" -> when (specifier) {
                        "one.one.one.one" -> "Cloudflare 1.1.1.1"
                        else -> specifier.ifBlank { "hostname" }
                    }
                    else -> if (mode.isBlank()) null else mode
                }
                _state.update { it.copy(privateDns = label) }
            } catch (_: Exception) {
                _state.update { it.copy(privateDns = null) }
            }
        }.start()
    }

    private fun bind() {
        if (bound) return
        if (!runCatching { Shizuku.pingBinder() }.getOrDefault(false)) return
        val permission = runCatching {
            Shizuku.isPreV11() || Shizuku.checkSelfPermission() == PackageManager.PERMISSION_GRANTED
        }.getOrDefault(false)
        if (!permission) return
        try {
            Shizuku.bindUserService(args, connection)
            bound = true
        } catch (error: Exception) {
            _state.update {
                it.copy(message = "Shizuku UserService: " + (error.message ?: "не удалось запустить"))
            }
        }
    }

    private fun isInstalled(): Boolean = runCatching {
        appContext.packageManager.getPackageInfo(SHIZUKU_PACKAGE, 0)
        true
    }.getOrDefault(false)

    private companion object {
        const val SHIZUKU_PACKAGE = "moe.shizuku.privileged.api"
        const val PERMISSION_REQUEST = 4117
    }
}
