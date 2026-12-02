package app.underworld.mobile.net

import android.os.Build
import com.wireguard.crypto.KeyPair
import java.io.IOException
import java.util.concurrent.TimeUnit
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.intOrNull
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.put
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody

class WarpException(message: String) : IOException(message)

/**
 * Minimal free-WARP registration client. Cloudflare returns a WireGuard peer
 * and a device address; no Underworld account, license or payment is involved.
 */
class WarpApi {
    private val client = OkHttpClient.Builder()
        .connectTimeout(15, TimeUnit.SECONDS)
        .readTimeout(25, TimeUnit.SECONDS)
        .writeTimeout(15, TimeUnit.SECONDS)
        .build()

    suspend fun register(): WarpProfile = withContext(Dispatchers.IO) {
        val keys = KeyPair()
        val requestBody = buildJsonObject {
            put("install_id", "")
            put("fcm_token", "")
            put("tos", java.time.Instant.now().toString())
            put("key", keys.publicKey.toBase64())
            put("type", "Android")
            put("model", Build.MODEL ?: "Android")
            put("locale", "en_US")
            put("warp_enabled", true)
        }

        val request = Request.Builder()
            .url(REGISTER_URL)
            .header("Content-Type", "application/json; charset=UTF-8")
            .header("User-Agent", "okhttp/3.12.1")
            .header("CF-Client-Version", "a-6.30-3596")
            .post(requestBody.toString().toRequestBody(JSON_MEDIA))
            .build()

        val raw = try {
            client.newCall(request).execute().use { response ->
                if (!response.isSuccessful) {
                    throw WarpException("WARP API ответил HTTP " + response.code)
                }
                response.body?.string()
                    ?: throw WarpException("WARP API вернул пустой ответ")
            }
        } catch (error: WarpException) {
            throw error
        } catch (error: IOException) {
            throw WarpException("Нет связи с WARP API")
        }

        parseResponse(raw, keys)
    }

    private fun parseResponse(raw: String, keys: KeyPair): WarpProfile = try {
        parseResponseUnsafe(raw, keys)
    } catch (error: WarpException) {
        throw error
    } catch (error: Exception) {
        throw WarpException("WARP API вернул неожиданный ответ")
    }

    private fun parseResponseUnsafe(raw: String, keys: KeyPair): WarpProfile {
        val root = runCatching { Json.parseToJsonElement(raw).jsonObject }
            .getOrElse { throw WarpException("WARP API вернул неожиданный ответ") }

        val config = root["config"]?.jsonObject
            ?: throw WarpException("В ответе WARP нет конфигурации")
        val peer = config["peers"]?.jsonArray?.firstOrNull()?.jsonObject
            ?: throw WarpException("В ответе WARP нет peer")
        val addresses = config["interface"]?.jsonObject
            ?.get("addresses")?.jsonObject
            ?: throw WarpException("В ответе WARP нет адреса")
        val addressV4 = addresses["v4"]?.jsonPrimitive?.contentOrNull
            ?.substringBefore('/')
            ?.takeIf { it.isNotBlank() }
            ?: throw WarpException("В ответе WARP нет IPv4-адреса")
        val addressV6 = addresses["v6"]?.jsonPrimitive?.contentOrNull
            ?.substringBefore('/')
            ?.takeIf { it.isNotBlank() }
        val peerKey = peer["public_key"]?.jsonPrimitive?.contentOrNull
            ?.takeIf { it.isNotBlank() }
            ?: throw WarpException("В ответе WARP нет публичного ключа")

        val endpoint = peer["endpoint"]?.jsonObject
        val endpointRaw = endpoint?.get("host")?.jsonPrimitive?.contentOrNull
            ?.takeIf { it.isNotBlank() }
            ?: "engage.cloudflareclient.com:2408"
        val endpointParts = splitHostPort(endpointRaw)
        val ports = endpoint?.get("ports")?.jsonArray
            ?.mapNotNull { it.jsonPrimitive.intOrNull }
            ?.filter { it in 1..65535 }
            .orEmpty()
        val endpointPort = ports.firstOrNull() ?: endpointParts.second
        val endpointIp = endpoint?.get("v4")?.jsonPrimitive?.contentOrNull
            ?.let { splitHostPort(it).first }
            ?.takeIf { it != "0.0.0.0" && it.isNotBlank() }
        val endpointIpV6 = endpoint?.get("v6")?.jsonPrimitive?.contentOrNull
            ?.let { splitHostPort(it).first }
            ?.takeIf { it.isNotBlank() }

        return WarpProfile(
            privateKey = keys.privateKey.toBase64(),
            peerPublicKey = peerKey,
            addressV4 = addressV4,
            addressV6 = addressV6,
            endpointHost = endpointParts.first,
            endpointIp = endpointIp,
            endpointIpV6 = endpointIpV6,
            endpointPort = endpointPort,
            endpointPorts = ports
        )
    }

    private fun splitHostPort(raw: String): Pair<String, Int> {
        val value = raw.trim()
        if (value.startsWith("[")) {
            val close = value.indexOf(']')
            if (close > 0) {
                val host = value.substring(1, close)
                val port = value.substring(close + 1).removePrefix(":")
                    .toIntOrNull()?.takeIf { it in 1..65535 } ?: 2408
                return host to port
            }
        }
        val colon = value.lastIndexOf(':')
        if (colon > 0) {
            val port = value.substring(colon + 1).toIntOrNull()
            if (port != null) {
                return value.substring(0, colon) to (port.takeIf { it in 1..65535 } ?: 2408)
            }
        }
        return value to 2408
    }

    private companion object {
        const val REGISTER_URL = "https://api.cloudflareclient.com/v0a4005/reg"
        val JSON_MEDIA = "application/json; charset=utf-8".toMediaType()
    }
}
