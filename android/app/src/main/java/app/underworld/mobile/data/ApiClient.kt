package app.underworld.mobile.data

import kotlinx.serialization.KSerializer
import kotlinx.serialization.json.Json
import kotlinx.serialization.encodeToString
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import java.io.IOException
import java.util.concurrent.TimeUnit

class ApiException(
    val code: String,
    override val message: String = code
) : Exception(message)

/**
 * Small JSON client for the existing Underworld API. It never logs request
 * bodies or the bearer token; full license keys exist only in memory for the
 * duration of an activation request.
 */
class ApiClient(
    baseUrl: String,
    private val token: () -> String?
) {
    private val root = baseUrl.trim().trimEnd('/')
    private val json = Json {
        ignoreUnknownKeys = true
        explicitNulls = false
    }
    private val mediaType = "application/json; charset=utf-8".toMediaType()
    private val client = OkHttpClient.Builder()
        .connectTimeout(15, TimeUnit.SECONDS)
        .readTimeout(20, TimeUnit.SECONDS)
        .writeTimeout(20, TimeUnit.SECONDS)
        .retryOnConnectionFailure(true)
        .build()

    suspend fun login(email: String, password: String): AuthResponse =
        send(
            post("/api/auth/login", json.encodeToString(LoginRequest(email.trim(), password)), auth = false),
            AuthResponse.serializer()
        )

    suspend fun register(email: String, password: String, name: String): AuthResponse =
        send(
            post(
                "/api/auth/register",
                json.encodeToString(RegisterRequest(email.trim(), password, name.trim(), true)),
                auth = false
            ),
            AuthResponse.serializer()
        )

    suspend fun me(): Account =
        send(get("/api/auth/me"), MeResponse.serializer()).account

    suspend fun logout() {
        execute(post("/api/auth/logout", null, auth = true))
    }

    /**
     * Удаление аккаунта. Пароль нужен серверу, приложение его не хранит и не
     * подставляет: без верного пароля запрос отклоняется.
     */
    suspend fun deleteAccount(password: String) {
        execute(
            requestBuilder("/api/auth/account", auth = true)
                .delete(json.encodeToString(DeleteAccountRequest(password)).toRequestBody(mediaType))
                .build()
        )
    }

    /**
     * Смена пароля. Текущий пароль проверяет сервер; остальные сессии
     * завершаются, а токен этого телефона остаётся действительным.
     */
    suspend fun changePassword(currentPassword: String, newPassword: String) {
        execute(
            post(
                "/api/auth/password",
                json.encodeToString(ChangePasswordRequest(currentPassword, newPassword)),
                auth = true
            )
        )
    }

    suspend fun licenses(): List<License> =
        send(get("/api/account/licenses"), LicenseListResponse.serializer()).licenses

    suspend fun claim(key: String): License =
        send(
            post("/api/account/licenses/claim", json.encodeToString(ClaimRequest(key.trim())), auth = true),
            LicenseResponse.serializer()
        ).license

    suspend fun activate(key: String, deviceId: String, deviceLabel: String): ActivateResponse =
        send(
            post(
                "/api/license/activate",
                json.encodeToString(ActivateRequest(key.trim(), deviceId, deviceLabel)),
                auth = false
            ),
            ActivateResponse.serializer()
        )

    suspend fun releaseDevice(licenseId: String, deviceId: Long): License =
        send(
            delete("/api/account/licenses/${enc(licenseId)}/devices/$deviceId"),
            LicenseResponse.serializer()
        ).license

    suspend fun setBlocked(licenseId: String, deviceId: Long, blocked: Boolean): License =
        send(
            patch(
                "/api/account/licenses/${enc(licenseId)}/devices/$deviceId",
                json.encodeToString(BlockRequest(blocked))
            ),
            LicenseResponse.serializer()
        ).license

   suspend fun startDeviceAuth(deviceId: String, deviceLabel: String): DeviceAuthStart =
 send(
 post(
 "/api/auth/device/start",
 json.encodeToString(DeviceStartRequest(deviceId, deviceLabel)),
 auth = false
 ),
 DeviceAuthStart.serializer()
 )

suspend fun pollDeviceAuth(deviceCode: String): DeviceAuthPoll =
 send(
 post(
 "/api/auth/device/poll",
 json.encodeToString(DevicePollRequest(deviceCode)),
 auth = false
 ),
 DeviceAuthPoll.serializer()
 )

suspend fun updatePrivacy(telemetry: Boolean): Account =
 send(
 patch("/api/account/privacy", json.encodeToString(PrivacyRequest(telemetry))),
 PrivacyResponse.serializer()
 ).account

suspend fun startTrial(): Account =
 send(post("/api/account/trial", null, auth = true), PrivacyResponse.serializer()).account

suspend fun games(): GameCatalog =
 send(get("/api/games/catalog"), GameCatalog.serializer())

suspend fun pingGame(gameId: String): GamePing =
 send(
 post("/api/games/ping", json.encodeToString(GamePingRequest(gameId)), auth = true),
 GamePing.serializer()
 )

 suspend fun health(): HealthResponse =
        send(get("/api/health", auth = false), HealthResponse.serializer())

    private fun enc(value: String): String = java.net.URLEncoder.encode(value, "UTF-8")

    private fun get(path: String, auth: Boolean = true): Request = requestBuilder(path, auth).get().build()

    private fun delete(path: String): Request = requestBuilder(path, true).delete().build()

    private fun post(path: String, body: String?, auth: Boolean): Request =
        requestBuilder(path, auth)
            .post((body ?: "").toRequestBody(mediaType))
            .build()

    private fun patch(path: String, body: String): Request =
        requestBuilder(path, true)
            .patch(body.toRequestBody(mediaType))
            .build()

    private fun requestBuilder(path: String, auth: Boolean): Request.Builder {
        val builder = Request.Builder()
            .url(root + path)
            .header("Accept", "application/json")
            .header("User-Agent", "UnderworldAndroid/0.1")
        if (auth) {
            val current = token()
                ?: throw ApiException("AUTH_REQUIRED", "Authorization required")
            builder.header("Authorization", "Bearer $current")
        }
        return builder
    }

    private suspend fun <T> send(request: Request, serializer: KSerializer<T>): T {
        val text = execute(request)
        return try {
            json.decodeFromString(serializer, text)
        } catch (error: Exception) {
            throw ApiException("BAD_RESPONSE", "Server returned an unexpected response")
        }
    }

    private suspend fun execute(request: Request): String = kotlinx.coroutines.withContext(kotlinx.coroutines.Dispatchers.IO) {
        try {
            client.newCall(request).execute().use { response ->
                val text = response.body?.string().orEmpty()
                if (!response.isSuccessful) {
                    throw parseError(response.code, text)
                }
                text
            }
        } catch (error: ApiException) {
            throw error
        } catch (error: IOException) {
            throw ApiException("NETWORK", error.message ?: "Network error")
        }
    }

    private fun parseError(status: Int, body: String): ApiException {
        val parsed = runCatching {
            json.decodeFromString(ErrorEnvelope.serializer(), body).error
        }.getOrNull()
        val code = parsed?.code ?: when (status) {
            401 -> "INVALID_SESSION"
            403 -> "FORBIDDEN"
            404 -> "NOT_FOUND"
            429 -> "RATE_LIMITED"
            else -> "HTTP_$status"
        }
        return ApiException(code, parsed?.message ?: code)
    }
}
