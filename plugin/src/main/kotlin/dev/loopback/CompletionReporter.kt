package dev.loopback

import dev.loopback.api.model.CheckResult
import dev.loopback.api.model.Completion
import java.util.UUID

/** What the learner is told after a report, or null when there is nothing to add. */
sealed interface ReportOutcome {
    data class Reported(
        val completion: Completion,
    ) : ReportOutcome

    /** The sign-in is missing or expired: the UI starts the sign-in flow. */
    data object SignInRequired : ReportOutcome

    /** An earlier lesson is unfinished. */
    data class EarlierLessonUnfinished(
        val message: String,
    ) : ReportOutcome

    /** The server could not be reached, even after the retries. */
    data class Offline(
        val message: String,
    ) : ReportOutcome

    /** The lesson is unknown to the server. */
    data class LessonNotFound(
        val message: String,
    ) : ReportOutcome

    data class Failed(
        val message: String,
    ) : ReportOutcome
}

/**
 * Reports a passed run once. One run gets one idempotency key, and every retry of that run reuses it,
 * so a report whose answer was lost is never recorded twice.
 */
class CompletionReporter(
    private val client: CompletionClient,
    private val newKey: () -> String = { UUID.randomUUID().toString() },
    private val maxAttempts: Int = MAX_ATTEMPTS,
) {
    /**
     * Null when [result] did not pass: a failed run is not a completion.
     * A retry of a stored report passes its original [key] and [zone].
     */
    fun report(
        lessonId: Int,
        result: CheckResult,
        key: String = newKey(),
        zone: String? = null,
    ): ReportOutcome? {
        if (!result.passed) return null
        var response = client.report(lessonId, result, key, zone)
        var attempt = 1
        while (attempt < maxAttempts && retryable(response)) {
            response = client.report(lessonId, result, key, zone)
            attempt++
        }
        return when (response) {
            is ContentResult.Success -> ReportOutcome.Reported(response.value)
            is ContentResult.Unauthorized -> ReportOutcome.SignInRequired
            is ContentResult.Conflict -> ReportOutcome.EarlierLessonUnfinished(response.message)
            is ContentResult.Offline -> ReportOutcome.Offline(response.message)
            is ContentResult.NotFound -> ReportOutcome.LessonNotFound(response.message)
            is ContentResult.Failure -> ReportOutcome.Failed(response.message)
        }
    }

    private fun retryable(response: ContentResult<Completion>) =
        response is ContentResult.Offline || (response is ContentResult.ServerError && response.status >= SERVER_ERROR)

    private companion object {
        const val MAX_ATTEMPTS = 3
        const val SERVER_ERROR = 500
    }
}
