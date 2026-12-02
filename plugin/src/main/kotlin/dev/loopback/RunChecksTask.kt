package dev.loopback

import com.intellij.openapi.progress.ProgressIndicator
import com.intellij.openapi.progress.Task
import com.intellij.openapi.project.Project
import dev.loopback.api.model.Lesson
import java.io.File

/** Runs the project's checks in the background with a progress indicator and shows the rows in the panel. */
class RunChecksTask(
    project: Project,
    private val panel: LessonPanel,
    private val lesson: Lesson,
) : Task.Backgroundable(project, "loopback: running checks", false) {
    private var feedback: Feedback? = null

    override fun run(indicator: ProgressIndicator) {
        indicator.isIndeterminate = true
        val result = CheckRunners.run(project.basePath?.let(::File))
        feedback = FeedbackMapper.map(result, LessonHints(lesson.hints, lesson.failureExplanations))
    }

    override fun onSuccess() {
        // The panel may show another lesson or a message by now; keep that view.
        feedback?.takeIf { panel.lesson === lesson }?.let { panel.showFeedback(lesson, it) }
        panel.setRunning(false)
    }

    override fun onThrowable(error: Throwable) {
        panel.setRunning(false)
    }

    companion object {
        fun start(
            project: Project,
            panel: LessonPanel,
        ) {
            val lesson = panel.lesson ?: return
            panel.setRunning(true)
            RunChecksTask(project, panel, lesson).queue()
        }
    }
}
