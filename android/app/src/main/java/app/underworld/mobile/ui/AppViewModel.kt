package app.underworld.mobile.ui

import android.app.Application
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import app.underworld.mobile.BuildConfig
import app.underworld.mobile.R
import app.underworld.mobile.data.Account
import app.underworld.mobile.data.ApiClient
import app.underworld.mobile.data.ApiException
import app.underworld.mobile.data.ConsentStore
import app.underworld.mobile.data.DeviceAuthStart
import app.underworld.mobile.data.DeviceIdentity
import app.underworld.mobile.data.Game
import app.underworld.mobile.data.GamePing
import app.underworld.mobile.data.GameRoute
import app.underworld.mobile.data.License
import app.underworld.mobile.data.SessionStore
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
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
 val health: HealthCheck? = null,
 val consentUnknown: Boolean = false,
 val telemetryAllowed: Boolean = false,
 val deviceAuth: DeviceAuthStart? = null,
 val deviceAuthChecking: Boolean = false,
 val deviceAuthError: String? = null,
 val games: List<Game> = emptyList(),
 val gameRoutes: List<GameRoute> = emptyList(),
 val gamesLoading: Boolean = false,
 val gamePing: GamePing? = null,
 val gamePinging: Boolean = false,
 val gameError: String? = null
)

class AppViewModel(application: Application) : AndroidViewModel(application) {
 private val app = application
 private val session = SessionStore(application)
 private val identity = DeviceIdentity(application)
 private val consentStore = ConsentStore(application)
 private val initialConsent = consentStore.read()
 private val api: ApiClient? = BuildConfig.API_URL
 .trim()
 .trimEnd('/')
 .takeIf { it.isNotEmpty() }
 ?.let { ApiClient(it, session::token) }
 private var devicePollJob: Job? = null

 val apiConfigured: Boolean = api != null
 val deviceLabel: String = identity.label()
 val apiHost: String = BuildConfig.API_URL
 .trim()
 .trimEnd('/')
 .removePrefix("https://")
 .removePrefix("http://")
 val accountUrl: String = ((BuildConfig.SITE_URL.ifBlank { BuildConfig.API_URL }).trim().trimEnd('/')) + "/account"

 private val _state = MutableStateFlow(
 AppState(
 consentUnknown = initialConsent == null,
 telemetryAllowed = initialConsent == true
 )
 )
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

 fun chooseTelemetry(allowed: Boolean) {
 consentStore.save(allowed)
 _state.update { it.copy(consentUnknown = false, telemetryAllowed = allowed) }
 if (session.token() != null) {
 viewModelScope.launch {
 runCatching { api?.updatePrivacy(allowed) }
 }
 }
 }

 fun reviewConsent() {
 _state.update { it.copy(consentUnknown = true) }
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
 it.copy(account = account, error = null, working = false)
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
 it.copy(account = account, error = null, working = false)
 }
 loadLicenses()
 }
 }
 }

 // ---- Вход через браузер ---------------------------------------------------
 fun startBrowserSignIn() {
 val client = api ?: return
 devicePollJob?.cancel()
 _state.update {
 it.copy(
 deviceAuth = null,
 deviceAuthChecking = true,
 deviceAuthError = null,
 error = null
 )
 }
 devicePollJob = viewModelScope.launch {
 try {
 val flow = client.startDeviceAuth(identity.id(), identity.label())
 _state.update { it.copy(deviceAuth = flow, deviceAuthChecking = false) }
 pollDeviceAuth(client, flow)
 } catch (error: ApiException) {
 _state.update {
 it.copy(
 deviceAuthChecking = false,
 deviceAuthError = error.userText(app)
 )
 }
 } catch (error: Exception) {
 _state.update {
 it.copy(
 deviceAuthChecking = false,
 deviceAuthError = error.userText(app)
 )
 }
 }
 }
 }

 private suspend fun pollDeviceAuth(client: ApiClient, flow: DeviceAuthStart) {
 var waited = 0L
 val interval = flow.interval.coerceIn(2, 10) * 1000L
 val budget = flow.expiresIn.coerceIn(60, 900) * 1000L
 while (waited < budget) {
 delay(interval)
 waited += interval
 try {
 val result = client.pollDeviceAuth(flow.deviceCode)
 if (result.status == "approved") {
 val token = result.token ?: throw ApiException("BAD_RESPONSE")
 val account = result.account ?: throw ApiException("BAD_RESPONSE")
 session.save(token)
 _state.update {
 it.copy(
 account = account,
 deviceAuth = null,
 deviceAuthChecking = false,
 deviceAuthError = null,
 error = null
 )
 }
 loadLicenses()
 return
 }
 } catch (error: ApiException) {
 if (error.code in setOf("DEVICE_EXPIRED", "DEVICE_DENIED", "DEVICE_CONSUMED", "DEVICE_NOT_FOUND")) {
 _state.update {
 it.copy(
 deviceAuth = null,
 deviceAuthChecking = false,
 deviceAuthError = error.userText(app)
 )
 }
 return
 }
 // Сетевая ошибка или 429: ждём следующий интервал, код ещё жив.
 } catch (_: Exception) {
 }
 }
 _state.update {
 it.copy(
 deviceAuth = null,
 deviceAuthChecking = false,
 deviceAuthError = app.getString(R.string.device_code_expired)
 )
 }
 }

 fun checkBrowserSignIn() {
 val client = api ?: return
 val flow = _state.value.deviceAuth ?: return
 if (_state.value.deviceAuthChecking) return
 viewModelScope.launch {
 _state.update { it.copy(deviceAuthChecking = true, deviceAuthError = null) }
 try {
 val result = client.pollDeviceAuth(flow.deviceCode)
 if (result.status == "approved") {
 val token = result.token ?: throw ApiException("BAD_RESPONSE")
 val account = result.account ?: throw ApiException("BAD_RESPONSE")
 session.save(token)
 devicePollJob?.cancel()
 _state.update {
 it.copy(
 account = account,
 deviceAuth = null,
 deviceAuthChecking = false,
 deviceAuthError = null
 )
 }
 loadLicenses()
 } else {
 _state.update {
 it.copy(
 deviceAuthChecking = false,
 notice = app.getString(R.string.device_pending)
 )
 }
 }
 } catch (error: Exception) {
 _state.update {
 it.copy(
 deviceAuthChecking = false,
 deviceAuthError = error.userText(app)
 )
 }
 }
 }
 }

 fun cancelBrowserSignIn() {
 devicePollJob?.cancel()
 devicePollJob = null
 _state.update {
 it.copy(deviceAuth = null, deviceAuthChecking = false, deviceAuthError = null)
 }
 }

 fun clearDeviceError() {
 _state.update { it.copy(deviceAuthError = null) }
 }

 // ---- Аккаунт и подписка ---------------------------------------------------
 fun logout() {
 viewModelScope.launch {
 runCatching { api?.logout() }
 session.clear()
 devicePollJob?.cancel()
 _state.update {
 it.copy(
 account = null,
 licenses = emptyList(),
 working = false,
 error = null,
 notice = null,
 deviceAuth = null,
 deviceAuthChecking = false,
 deviceAuthError = null,
 gamePing = null,
 gameError = null
 )
 }
 }
 }

 /**
 * Удаление аккаунта вместе со всеми сессиями. Пароль проверяет сервер; при
 * ошибке остаёмся в аккаунте и показываем причину.
 */
 fun deleteAccount(password: String) {
 val client = api ?: return
 if (password.isEmpty()) {
 setError(R.string.error_invalid_password)
 return
 }
 viewModelScope.launch {
 _state.update { it.copy(working = true, error = null, notice = null) }
 try {
 client.deleteAccount(password)
 session.clear()
 _state.update {
 it.copy(
 working = false,
 account = null,
 licenses = emptyList(),
 gamePing = null,
 gameError = null,
 deviceAuth = null,
 deviceAuthChecking = false,
 deviceAuthError = null,
 notice = app.getString(R.string.account_deleted)
 )
 }
 } catch (error: ApiException) {
 handleActionError(error)
 } catch (error: Exception) {
 handleActionError(error)
 }
 }
 }

 /**
  * Смена пароля: сервер сам проверяет текущий и завершает другие сессии.
  * Этот телефон остаётся в системе — его токен не меняется.
  */
 fun changePassword(currentPassword: String, newPassword: String) {
  val client = api ?: return
  if (currentPassword.isEmpty()) {
   setError(R.string.error_invalid_password)
   return
  }
  if (newPassword == currentPassword) {
   setError(R.string.error_same_password)
   return
  }
  viewModelScope.launch {
   _state.update { it.copy(working = true, error = null, notice = null) }
   try {
    client.changePassword(currentPassword, newPassword)
    _state.update { it.copy(working = false, notice = app.getString(R.string.password_changed)) }
   } catch (error: Exception) {
    handleActionError(error)
   }
  }
 }

 fun refresh() {
 refreshAccount()
 loadLicenses()
 }

 private fun refreshAccount() {
 val client = api ?: return
 if (session.token() == null) return
 viewModelScope.launch {
 runCatching { client.me() }.onSuccess { account ->
 _state.update { it.copy(account = account) }
 }
 }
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
 it.copy(loadingLicenses = false, error = error.userText(app))
 }
 }
 } catch (error: Exception) {
 _state.update {
 it.copy(loadingLicenses = false, error = error.userText(app))
 }
 }
 }
 }

 fun startTrial() {
 val client = api ?: return
 viewModelScope.launch {
 _state.update { it.copy(working = true, error = null) }
 try {
 val account = client.startTrial()
 _state.update {
 it.copy(
 working = false,
 account = account,
 notice = app.getString(R.string.trial_started)
 )
 }
 loadLicenses()
 } catch (error: ApiException) {
 handleActionError(error)
 } catch (error: Exception) {
 handleActionError(error)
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
 it.copy(working = false, notice = app.getString(R.string.claim_success))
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
 it.copy(working = false, notice = app.getString(R.string.activate_success))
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

 // ---- Игры -----------------------------------------------------------------
 fun loadGames(force: Boolean = false) {
 val client = api ?: return
 if (!force && (_state.value.games.isNotEmpty() || _state.value.gamesLoading)) return
 viewModelScope.launch {
 _state.update { it.copy(gamesLoading = true, gameError = null) }
 try {
 val catalog = client.games()
 _state.update {
 it.copy(
 games = catalog.games,
 gameRoutes = catalog.routes,
 gamesLoading = false
 )
 }
 } catch (error: Exception) {
 _state.update {
 it.copy(gamesLoading = false, gameError = error.userText(app))
 }
 }
 }
 }

 fun pingGame(gameId: String) {
 val client = api ?: return
 if (_state.value.gamePinging) return
 viewModelScope.launch {
 _state.update { it.copy(gamePinging = true, gameError = null, gamePing = null) }
 try {
 val ping = client.pingGame(gameId)
 _state.update { it.copy(gamePinging = false, gamePing = ping) }
 } catch (error: Exception) {
 _state.update {
 it.copy(gamePinging = false, gameError = error.userText(app))
 }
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
 devicePollJob?.cancel()
 _state.update {
 it.copy(
 account = null,
 licenses = emptyList(),
 booting = false,
 working = false,
 error = app.getString(R.string.error_auth),
 deviceAuth = null,
 deviceAuthChecking = false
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
