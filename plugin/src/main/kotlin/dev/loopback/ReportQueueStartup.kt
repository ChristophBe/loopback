package dev.loopback

import com.intellij.notification.NotificationGroupManager
import com.intellij.notification.NotificationType
import com.intellij.openapi.application.PathManager
import com.intellij.openapi.project.Project
import com.intellij.openapi.startup.ProjectActivity
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.withContext
import java.nio.file.Path
import kotlin.time.Duration.Companion.minutes

/** Builds the reporter that all runs of this IDE share, so reports keep their order across projects. */
object CompletionReporting {
    private val file: Path get() = Path.of(PathManager.getSystemPath(), "loopback", "pending-reports.json")
    private val queue by lazy { ReportQueue(file) }

    fun isQueueEmpty(): Boolean = queue.isEmpty()

    fun create(
        project: Project,
        baseUrl: () -> String,
    ): QueuedCompletionReporter {
        val tokens = StoredTokenProvider(PasswordSafeTokenStore(), AuthClient(baseUrl))
        return QueuedCompletionReporter(
            CompletionReporter(CompletionClient(baseUrl, tokens)),
            queue,
            onEvent = { notifyEvent(project, it) },
        )
    }

    private fun notifyEvent(
        project: Project,
        event: FlushEvent,
    ) {
        val (text, type) =
            when (event) {
                is FlushEvent.Sent -> "A queued lesson report was sent." to NotificationType.INFORMATION
                is FlushEvent.Dropped ->
                    "A queued report for lesson ${event.report.lessonId} was dropped: ${event.reason}" to
                        NotificationType.WARNING
            }
        NotificationGroupManager
            .getInstance()
            .getNotificationGroup("loopback")
            .createNotification(text, type)
            .notify(project)
    }
}

/** Sends the queued reports when the IDE starts and then every minute while the project is open. */
class ReportQueueStartup : ProjectActivity {
    override suspend fun execute(project: Project) {
        val baseUrl = { LoopbackSettings.getInstance().apiBaseUrl }
        while (true) {
            withContext(Dispatchers.IO) {
                try {
                    if (!CompletionReporting.isQueueEmpty()) CompletionReporting.create(project, baseUrl).flush()
                } catch (
                    @Suppress("TooGenericExceptionCaught") _: RuntimeException,
                ) {
                    // Keep the queue and try again in a minute.
                }
            }
            delay(1.minutes)
        }
    }
}
