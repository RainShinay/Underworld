package app.underworld.mobile.ui

import android.app.Application
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import app.underworld.mobile.BuildConfig
import app.underworld.mobile.R
import app.underworld.mobile.data.Account
import app.underworld.mobile.data.ApiClient
import app.underworld.mobile.data.ApiException
import app.underworld.mobile.data.DeviceIdentity
import app.underworld.mobile.data.License
import app.underworld.mobile.data.SessionStore
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

data class HealthCheck(val ok: Boolean, val text: String)

data class AppState(
    val booting: Boolean = true,
    val account: Account? = null,
    val licenses: List<License> = emptyList(),
    val loadingLicenses: Boolean = false,
    val working: Boolean = false,
    val error: String? = null,
    val notice: String? = null,
    val checkingHealth: Boolean = false,
    val health: HealthCheck? = null
)

class AppViewModel(application: Application) : AndroidViewModel(application) {
    private val app = application
    private val session = SessionStore(application)
    private val identity = DeviceIdentity(application)
    private val api: ApiClient? = BuildConfig.API_URL
        .trim()
        .trimEnd('/')
        .takeIf { it.isNotEmpty() }
        ?.let { ApiClient(it, session::token) }

    val apiConfigured: Boolean = api != null
    val deviceLabel: String = identity.label()
    val apiHost: String = BuildConfig.API_URL
        .trim()
        .trimEnd('/')
        .removePrefix("https://")
        .removePrefix("http://")

    private val _state = MutableStateFlow(AppState())
    val state: StateFlow<AppState> = _state.asStateFlow()

    init {
        bootstrap()
    }

    private fun bootstrap() {
        viewModelScope.launch {
            val client = api
            if (client == null || session.token() == null) {
                _state.update { it.copy(booting = false) }
                return@launch
            }
            try {
                val account = client.me()
                _state.update { it.copy(account = account, booting = false) }
                loadLicenses()
            } catch (error: ApiException) {
                if (isAuthError(error.code)) {
                    session.clear()
                    _state.update { it.copy(booting = false) }
                } else {
                    _state.update {
                        it.copy(booting = false, error = error.userText(app))
                    }
                }
            } catch (error: Exception) {
                _state.update {
                    it.copy(booting = false, error = error.userText(app))
                }
            }
        }
    }

    fun signIn(email: String, password: String) {
        if (api == null) return
        when {
            email.isBlank() -> setError(R.string.error_invalid_email)
            password.isEmpty() -> setError(R.string.error_password_short)
            else -> launchWork {
                val result = api.login(email, password)
                val token = result.token ?: throw ApiException("BAD_RESPONSE")
                val account = result.account ?: throw ApiException("BAD_RESPONSE")
                session.save(token)
                _state.update {
                    it.copy(
                        account = account,
                        error = null,
                        working = false
                    )
                }
                loadLicenses()
            }
        }
    }

    fun register(email: String, password: String, name: String, acceptedTerms: Boolean) {
        if (api == null) return
        when {
            !acceptedTerms -> setError(R.string.error_terms)
            email.isBlank() -> setError(R.string.error_invalid_email)
            password.length < 10 -> setError(R.string.error_password_short)
            else -> launchWork {
                val result = api.register(email, password, name)
                val token = result.token ?: throw ApiException("BAD_RESPONSE")
                val account = result.account ?: throw ApiException("BAD_RESPONSE")
                session.save(token)
                _state.update {
                    it.copy(
                        account = account,
                        error = null,
                        working = false
                    )
                }
                loadLicenses()
            }
        }
    }

    fun logout() {
        viewModelScope.launch {
            runCatching { api?.logout() }
            session.clear()
            _state.value = AppState(booting = false)
        }
    }

    fun refresh() {
        loadLicenses()
    }

    private fun loadLicenses() {
        val client = api ?: return
        viewModelScope.launch {
            _state.update { it.copy(loadingLicenses = true) }
            try {
                val licenses = client.licenses()
                _state.update {
                    it.copy(licenses = licenses, loadingLicenses = false)
                }
            } catch (error: ApiException) {
                if (isAuthError(error.code)) {
                    expire()
                } else {
                    _state.update {
                        it.copy(
                            loadingLicenses = false,
                            error = error.userText(app)
                        )
                    }
                }
            } catch (error: Exception) {
                _state.update {
                    it.copy(
                        loadingLicenses = false,
                        error = error.userText(app)
                    )
                }
            }
        }
    }

    fun claim(key: String, onSuccess: () -> Unit) {
        val client = api ?: return
        if (key.trim().length < 8) {
            setError(R.string.error_invalid_key)
            return
        }
        viewModelScope.launch {
            _state.update { it.copy(working = true, error = null) }
            try {
                client.claim(key)
                _state.update {
                    it.copy(
                        working = false,
                        notice = app.getString(R.string.claim_success)
                    )
                }
                loadLicenses()
                onSuccess()
            } catch (error: ApiException) {
                handleActionError(error)
            } catch (error: Exception) {
                handleActionError(error)
            }
        }
    }

    fun activate(key: String, onSuccess: () -> Unit) {
        val client = api ?: return
        if (key.trim().length < 8) {
            setError(R.string.error_invalid_key)
            return
        }
        viewModelScope.launch {
            _state.update { it.copy(working = true, error = null) }
            try {
                client.activate(key, identity.id(), identity.label())
                _state.update {
                    it.copy(
                        working = false,
                        notice = app.getString(R.string.activate_success)
                    )
                }
                loadLicenses()
                onSuccess()
            } catch (error: ApiException) {
                handleActionError(error)
            } catch (error: Exception) {
                handleActionError(error)
            }
        }
    }

    fun releaseDevice(licenseId: String, deviceId: Long, onSuccess: () -> Unit) {
        val client = api ?: return
        deviceAction(
            success = R.string.device_released,
            action = { client.releaseDevice(licenseId, deviceId) },
            onSuccess = onSuccess
        )
    }

    fun setBlocked(
        licenseId: String,
        deviceId: Long,
        blocked: Boolean,
        onSuccess: () -> Unit
    ) {
        val client = api ?: return
        deviceAction(
            success = if (blocked) R.string.device_blocked_done else R.string.device_unblocked_done,
            action = { client.setBlocked(licenseId, deviceId, blocked) },
            onSuccess = onSuccess
        )
    }

    private fun deviceAction(
        success: Int,
        action: suspend () -> License,
        onSuccess: () -> Unit
    ) {
        viewModelScope.launch {
            _state.update { it.copy(working = true, error = null) }
            try {
                action()
                _state.update {
                    it.copy(working = false, notice = app.getString(success))
                }
                loadLicenses()
                onSuccess()
            } catch (error: ApiException) {
                handleActionError(error)
            } catch (error: Exception) {
                handleActionError(error)
            }
        }
    }

    fun checkHealth() {
        val client = api ?: return
        viewModelScope.launch {
            _state.update { it.copy(checkingHealth = true, health = null) }
            try {
                val health = client.health()
                val label = listOfNotNull(health.service, health.version)
                    .joinToString(" ")
                    .ifBlank { "ok" }
                _state.update {
                    it.copy(
                        checkingHealth = false,
                        health = HealthCheck(
                            ok = true,
                            text = app.getString(R.string.health_ok, label)
                        )
                    )
                }
            } catch (error: Exception) {
                _state.update {
                    it.copy(
                        checkingHealth = false,
                        health = HealthCheck(
                            ok = false,
                            text = app.getString(R.string.health_fail, error.userText(app))
                        )
                    )
                }
            }
        }
    }

    fun clearError() {
        _state.update { it.copy(error = null) }
    }

    fun consumeNotice() {
        _state.update { it.copy(notice = null) }
    }

    private fun setError(res: Int) {
        _state.update { it.copy(error = app.getString(res)) }
    }

    private fun launchWork(block: suspend () -> Unit) {
        viewModelScope.launch {
            _state.update { it.copy(working = true, error = null) }
            try {
                block()
            } catch (error: ApiException) {
                handleActionError(error)
            } catch (error: Exception) {
                handleActionError(error)
            }
        }
    }

    private fun handleActionError(error: Exception) {
        if (error is ApiException && isAuthError(error.code)) {
            expire()
            return
        }
        _state.update {
            it.copy(working = false, error = error.userText(app))
        }
    }

    private fun expire() {
        session.clear()
        _state.update {
            AppState(
                booting = false,
                error = app.getString(R.string.error_auth)
            )
        }
    }

    private fun isAuthError(code: String): Boolean = code in setOf(
        "AUTH_REQUIRED",
        "INVALID_SESSION",
        "SESSION_EXPIRED",
        "UNAUTHORIZED"
    )
}
