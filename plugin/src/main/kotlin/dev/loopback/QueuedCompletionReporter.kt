package dev.loopback

import dev.loopback.api.model.CheckResult
import java.util.UUID

/** A queued report the server answered for good, so it left the queue. */
sealed interface FlushEvent {
    val report: PendingReport

    data class Sent(
        override val report: PendingReport,
    ) : FlushEvent

    /** The server answered 409 or 404: the report is dropped and the learner is told. */
    data class Dropped(
        override val report: PendingReport,
        val reason: String,
    ) : FlushEvent
}

/**
 * Wraps a [CompletionReporter] with a [ReportQueue]: a report that fails because the network is unreachable
 * is stored, and sent later in order with its original idempotency key.
 */
class QueuedCompletionReporter(
    private val reporter: CompletionReporter,
    private val queue: ReportQueue,
    private val newKey: () -> String = { UUID.randomUUID().toString() },
    private val onEvent: (FlushEvent) -> Unit = {},
) {
    /**
     * Sends what is queued, oldest first, and tells [onEvent] about each settled report.
     * Stops at the first report that cannot be settled now.
     */
    fun flush(): List<FlushEvent> = synchronized(queue) { flushLocked() }

    private fun flushLocked(): List<FlushEvent> {
        val events = mutableListOf<FlushEvent>()
        for (pending in queue.all()) {
            val event = settle(pending) ?: break
            queue.remove(pending.idempotencyKey)
            events += event
            onEvent(event)
        }
        return events
    }

    /**
     * Reports [result] after the queue is flushed, so the order of the runs is kept. An unreachable server
     * queues the report and returns [ReportOutcome.Offline]. Null when [result] did not pass.
     */
    fun report(
        lessonId: Int,
        result: CheckResult,
    ): ReportOutcome? = if (result.passed) synchronized(queue) { reportLocked(lessonId, result) } else null

    private fun reportLocked(
        lessonId: Int,
        result: CheckResult,
    ): ReportOutcome {
        val pending = PendingReport(lessonId, newKey(), result)
        flushLocked()
        val outcome =
            if (queue.isEmpty()) {
                reporter.report(lessonId, result, pending.idempotencyKey) ?: ReportOutcome.Failed("not passed")
            } else {
                ReportOutcome.Offline("queued behind earlier reports")
            }
        if (outcome is ReportOutcome.Offline) queue.add(pending)
        return outcome
    }

    /** Null while the report has to stay queued: offline, signed out or a server error. */
    private fun settle(pending: PendingReport): FlushEvent? =
        when (val outcome = reporter.report(pending.lessonId, pending.result, pending.idempotencyKey)) {
            is ReportOutcome.Reported -> FlushEvent.Sent(pending)
            is ReportOutcome.EarlierLessonUnfinished -> FlushEvent.Dropped(pending, outcome.message)
            is ReportOutcome.LessonNotFound -> FlushEvent.Dropped(pending, outcome.message)
            else -> null
        }
}
