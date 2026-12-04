package dev.loopback

import com.intellij.notification.NotificationGroupManager
import com.intellij.notification.NotificationType
import com.intellij.openapi.application.ApplicationManager
import com.intellij.openapi.progress.ProgressIndicator
import com.intellij.openapi.progress.Task
import com.intellij.openapi.project.Project
import dev.loopback.api.model.CheckResult
import dev.loopback.api.model.Lesson
import java.io.File

/** Runs the project's checks in the background with a progress indicator and shows the rows in the panel. */
class RunChecksTask(
    project: Project,
    private val panel: LessonPanel,
    private val lesson: Lesson,
    private val onReported: () -> Unit = {},
) : Task.Backgroundable(project, "loopback: running checks", false) {
    private var feedback: Feedback? = null
    private var result: CheckResult? = null
    private val baseUrl = { LoopbackSettings.getInstance().apiBaseUrl }

    override fun run(indicator: ProgressIndicator) {
        indicator.isIndeterminate = true
        val result = CheckRunners.run(checkFolder())
        feedback = FeedbackMapper.map(result, LessonHints(lesson.hints, lesson.failureExplanations))
        this.result = result
    }

    private fun checkFolder(): File? =
        LoopbackSettings
            .getInstance()
            .folder
            ?.let(::File)
            ?.takeIf(File::isDirectory)
            ?: project.basePath?.let(::File)

    /** Reports after the feedback is on screen, so a slow server never delays it. */
    private fun reportInBackground(result: CheckResult) =
        ApplicationManager.getApplication().executeOnPooledThread {
            val outcome =
                try {
                    CompletionReporting.create(project, baseUrl).report(lesson.id, result)
                } catch (
                    @Suppress("TooGenericExceptionCaught") e: RuntimeException,
                ) {
                    ReportOutcome.Failed(e.message ?: "unexpected error")
                }
            outcome?.let { ApplicationManager.getApplication().invokeLater { announce(it) } }
        }

    override fun onSuccess() {
        // The panel may show another lesson or a message by now; keep that view.
        feedback?.takeIf { panel.lesson === lesson }?.let { panel.showFeedback(lesson, it) }
        panel.setRunning(false)
        result?.let(::reportInBackground)
    }

    private fun announce(outcome: ReportOutcome) {
        when (outcome) {
            is ReportOutcome.Reported -> {
                notify("Lesson complete.", NotificationType.INFORMATION)
                onReported()
            }
            is ReportOutcome.EarlierLessonUnfinished ->
                notify("Finish the earlier lesson first (${outcome.message}).", NotificationType.WARNING)
            is ReportOutcome.Offline ->
                notify("Offline: the result is sent when the server is reachable.", NotificationType.INFORMATION)
            is ReportOutcome.LessonNotFound ->
                notify("The checks passed but the lesson is unknown: ${outcome.message}", NotificationType.WARNING)
            is ReportOutcome.Failed ->
                notify("The checks passed but could not be reported: ${outcome.message}", NotificationType.WARNING)
            ReportOutcome.SignInRequired -> {
                notify("Sign in, then run the checks again to report your result.", NotificationType.INFORMATION)
                val auth = AuthClient(baseUrl)
                SignInDialog(project, DeviceLogin(auth, PasswordSafeTokenStore())).show()
            }
        }
    }

    private fun notify(
        text: String,
        type: NotificationType,
    ) = NotificationGroupManager
        .getInstance()
        .getNotificationGroup("loopback")
        .createNotification(text, type)
        .notify(project)

    override fun onThrowable(error: Throwable) {
        panel.setRunning(false)
    }

    companion object {
        fun start(
            project: Project,
            panel: LessonPanel,
            onReported: () -> Unit = {},
        ) {
            val lesson = panel.lesson ?: return
            panel.setRunning(true)
            RunChecksTask(project, panel, lesson, onReported).queue()
        }
    }
}
