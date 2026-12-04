package dev.loopback

import com.google.gson.Gson
import com.google.gson.GsonBuilder
import com.google.gson.JsonDeserializer
import com.google.gson.JsonParseException
import dev.loopback.api.model.CheckResult
import dev.loopback.api.model.Completion
import java.io.IOException
import java.net.URI
import java.net.http.HttpClient
import java.net.http.HttpRequest
import java.net.http.HttpResponse
import java.time.Duration
import java.time.OffsetDateTime
import java.time.ZoneId

/** Reports a passing check result with POST /lessons/{id}/completions. */
class CompletionClient(
    private val baseUrl: () -> String,
    private val tokens: TokenProvider,
    private val timeZone: () -> String = { ZoneId.systemDefault().id },
    private val http: HttpClient = HttpClient.newBuilder().followRedirects(HttpClient.Redirect.NORMAL).build(),
) {
    private val gson: Gson =
        GsonBuilder()
            .registerTypeAdapter(
                OffsetDateTime::class.java,
                JsonDeserializer { json, _, _ -> OffsetDateTime.parse(json.asString) },
            ).create()

    /**
     * A retry with the same [idempotencyKey] is safe: the server answers 200 with the stored completion.
     * [zone] is the time zone of the completion; null sends the current one.
     */
    fun report(
        lessonId: Int,
        result: CheckResult,
        idempotencyKey: String,
        zone: String? = null,
    ): ContentResult<Completion> =
        when (val response = send(lessonId, result, idempotencyKey, zone)) {
            is ContentResult.Failure -> response
            is ContentResult.Success -> map(response.value)
        }

    private fun send(
        lessonId: Int,
        result: CheckResult,
        idempotencyKey: String,
        zone: String?,
    ): ContentResult<HttpResponse<String>> =
        try {
            val request =
                HttpRequest
                    .newBuilder(URI.create(baseUrl().trimEnd('/') + "/lessons/$lessonId/completions"))
                    .timeout(TIMEOUT)
                    .header("Accept", "application/json")
                    .header("Content-Type", "application/json")
                    .header("Idempotency-Key", idempotencyKey)
                    .header("X-Time-Zone", zone ?: timeZone())
                    .apply { tokens.token()?.let { header("Authorization", "Bearer $it") } }
                    .POST(HttpRequest.BodyPublishers.ofString(gson.toJson(result)))
                    .build()
            ContentResult.Success(http.send(request, HttpResponse.BodyHandlers.ofString()))
        } catch (e: IllegalArgumentException) {
            ContentResult.ServerError(0, "invalid base url: ${e.message}")
        } catch (e: IOException) {
            ContentResult.Offline(e.message ?: "offline")
        } catch (e: InterruptedException) {
            Thread.currentThread().interrupt()
            ContentResult.Offline(e.message ?: "interrupted")
        }

    private fun map(response: HttpResponse<String>): ContentResult<Completion> =
        when (val status = response.statusCode()) {
            HTTP_OK, HTTP_CREATED -> parse(response.body())
            HTTP_UNAUTHORIZED -> ContentResult.Unauthorized(errorMessage(response.body(), "unauthorized"))
            HTTP_NOT_FOUND -> ContentResult.NotFound(errorMessage(response.body(), "not found"))
            HTTP_CONFLICT -> ContentResult.Conflict(errorMessage(response.body(), "conflict"))
            else -> ContentResult.ServerError(status, errorMessage(response.body(), "HTTP $status"))
        }

    private fun parse(body: String): ContentResult<Completion> =
        try {
            gson.fromJson(body, Completion::class.java)?.let { ContentResult.Success(it) }
                ?: ContentResult.ServerError(HTTP_OK, "empty response")
        } catch (e: JsonParseException) {
            ContentResult.ServerError(HTTP_OK, "unreadable response: ${e.message}")
        }

    private fun errorMessage(
        body: String,
        fallback: String,
    ): String =
        try {
            gson.fromJson(body, dev.loopback.api.model.Error::class.java)?.errorDescription ?: fallback
        } catch (_: JsonParseException) {
            fallback
        }

    private companion object {
        const val HTTP_OK = 200
        const val HTTP_CREATED = 201
        const val HTTP_UNAUTHORIZED = 401
        const val HTTP_NOT_FOUND = 404
        const val HTTP_CONFLICT = 409
        val TIMEOUT: Duration = Duration.ofSeconds(10)
    }
}
