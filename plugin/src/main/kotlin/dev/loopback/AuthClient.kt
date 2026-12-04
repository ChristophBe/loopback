package dev.loopback

import com.google.gson.Gson
import com.google.gson.JsonParseException
import dev.loopback.api.model.DeviceAuthorization
import dev.loopback.api.model.RefreshRequest
import dev.loopback.api.model.TokenRequest
import dev.loopback.api.model.TokenResponse
import java.io.IOException
import java.net.URI
import java.net.http.HttpClient
import java.net.http.HttpRequest
import java.net.http.HttpResponse
import java.time.Duration

/** Result of one poll of POST /auth/token. */
sealed interface TokenPoll {
    data class Granted(
        val tokens: TokenResponse,
    ) : TokenPoll

    /** The learner has not approved the code yet. */
    data object Pending : TokenPoll

    /** The server asks for a longer interval between polls. */
    data object SlowDown : TokenPoll

    data object Expired : TokenPoll

    data object Denied : TokenPoll

    data class Offline(
        val message: String,
    ) : TokenPoll

    data class Failed(
        val message: String,
    ) : TokenPoll
}

/** Calls the unauthenticated /auth endpoints used by the device-code sign-in. */
class AuthClient(
    private val baseUrl: () -> String,
    private val http: HttpClient = HttpClient.newBuilder().followRedirects(HttpClient.Redirect.NORMAL).build(),
) {
    private val gson = Gson()

    fun startDeviceAuthorization(): ContentResult<DeviceAuthorization> =
        when (val response = post("/auth/device", null)) {
            is ContentResult.Failure -> response
            is ContentResult.Success -> parse(response.value, DeviceAuthorization::class.java)
        }

    fun pollToken(deviceCode: String): TokenPoll =
        when (val response = post("/auth/token", gson.toJson(TokenRequest(deviceCode)))) {
            is ContentResult.Offline -> TokenPoll.Offline(response.message)
            is ContentResult.Failure -> TokenPoll.Failed(response.message)
            is ContentResult.Success -> pollOutcome(response.value)
        }

    /** A 401, or a 400 with invalid_grant, means the refresh token is dead: [ContentResult.Unauthorized]. */
    fun refresh(refreshToken: String): ContentResult<TokenResponse> =
        when (val response = post("/auth/refresh", gson.toJson(RefreshRequest(refreshToken)))) {
            is ContentResult.Failure -> response
            is ContentResult.Success -> {
                val status = response.value.statusCode()
                val error = errorOf(response.value.body())
                val invalidGrant = status == HTTP_BAD_REQUEST && error?.first == "invalid_grant"
                val rejected = status == HTTP_UNAUTHORIZED || invalidGrant
                if (rejected) {
                    ContentResult.Unauthorized(error?.second ?: "unauthorized")
                } else {
                    complete(parse(response.value, TokenResponse::class.java))
                }
            }
        }

    /**
     * Revokes the refresh token with POST /auth/logout. The server answers 204 for an unknown or already revoked
     * token too, so [ContentResult.Success] means the token is dead.
     */
    fun logout(refreshToken: String): ContentResult<Unit> =
        when (val response = post("/auth/logout", gson.toJson(RefreshRequest(refreshToken)))) {
            is ContentResult.Failure -> response
            is ContentResult.Success -> {
                val status = response.value.statusCode()
                if (status in HTTP_OK..HTTP_LAST_SUCCESS) {
                    ContentResult.Success(Unit)
                } else {
                    ContentResult.ServerError(status, errorOf(response.value.body())?.second ?: "HTTP $status")
                }
            }
        }

    private fun pollOutcome(response: HttpResponse<String>): TokenPoll {
        if (response.statusCode() in HTTP_OK..HTTP_LAST_SUCCESS) {
            return when (val parsed = complete(parse(response.body(), TokenResponse::class.java))) {
                is ContentResult.Success -> TokenPoll.Granted(parsed.value)
                is ContentResult.Failure -> TokenPoll.Failed(parsed.message)
            }
        }
        val (code, description) = errorOf(response.body()) ?: (null to null)
        return when (code) {
            "authorization_pending" -> TokenPoll.Pending
            "slow_down" -> TokenPoll.SlowDown
            "expired_token" -> TokenPoll.Expired
            "access_denied" -> TokenPoll.Denied
            else -> TokenPoll.Failed(description ?: "HTTP ${response.statusCode()}")
        }
    }

    private fun post(
        path: String,
        json: String?,
    ): ContentResult<HttpResponse<String>> =
        try {
            val request =
                HttpRequest
                    .newBuilder(URI.create(baseUrl().trimEnd('/') + path))
                    .timeout(TIMEOUT)
                    .header("Accept", "application/json")
                    .header("Content-Type", "application/json")
                    .POST(HttpRequest.BodyPublishers.ofString(json ?: "{}"))
                    .build()
            ContentResult.Success(http.send(request, HttpResponse.BodyHandlers.ofString()))
        } catch (e: IllegalArgumentException) {
            ContentResult.Offline("invalid base url: ${e.message}")
        } catch (e: IOException) {
            ContentResult.Offline(e.message ?: "offline")
        } catch (e: InterruptedException) {
            Thread.currentThread().interrupt()
            ContentResult.Offline(e.message ?: "interrupted")
        }

    /** Gson ignores Kotlin's null checks, so a token response without its tokens is rejected here. */
    @Suppress("SENSELESS_COMPARISON")
    private fun complete(result: ContentResult<TokenResponse>): ContentResult<TokenResponse> =
        if (result is ContentResult.Success && result.value.let { it.accessToken == null || it.refreshToken == null }) {
            ContentResult.ServerError(HTTP_OK, "incomplete token response")
        } else {
            result
        }

    private fun <T> parse(
        response: HttpResponse<String>,
        type: Class<T>,
    ): ContentResult<T> {
        val status = response.statusCode()
        return if (status in HTTP_OK..HTTP_LAST_SUCCESS) {
            parse(response.body(), type)
        } else {
            ContentResult.ServerError(status, errorOf(response.body())?.second ?: "HTTP $status")
        }
    }

    private fun <T> parse(
        body: String,
        type: Class<T>,
    ): ContentResult<T> =
        try {
            gson.fromJson(body, type)?.let { ContentResult.Success(it) }
                ?: ContentResult.ServerError(HTTP_OK, "empty response")
        } catch (e: JsonParseException) {
            ContentResult.ServerError(HTTP_OK, "unreadable response: ${e.message}")
        }

    /** The error code and description of an error body, or null when the body is not one. */
    private fun errorOf(body: String): Pair<String, String?>? =
        try {
            gson.fromJson(body, ErrorBody::class.java)?.let { b -> b.error?.let { it to b.errorDescription } }
        } catch (_: JsonParseException) {
            null
        }

    /** Lenient view of an error body, so that an unknown error code does not fail the parse. */
    private data class ErrorBody(
        val error: String? = null,
        val errorDescription: String? = null,
    )

    private companion object {
        const val HTTP_OK = 200
        const val HTTP_LAST_SUCCESS = 299
        const val HTTP_BAD_REQUEST = 400
        const val HTTP_UNAUTHORIZED = 401
        val TIMEOUT: Duration = Duration.ofSeconds(10)
    }
}
