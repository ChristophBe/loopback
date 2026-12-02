package dev.loopback

import com.intellij.openapi.application.ApplicationManager
import com.intellij.openapi.project.DumbAware
import com.intellij.openapi.project.Project
import com.intellij.openapi.wm.ToolWindow
import com.intellij.openapi.wm.ToolWindowFactory
import com.intellij.ui.content.ContentFactory
import java.awt.BorderLayout
import javax.swing.JPanel

class LoopbackToolWindowFactory :
    ToolWindowFactory,
    DumbAware {
    override fun createToolWindowContent(
        project: Project,
        toolWindow: ToolWindow,
    ) {
        val panel = LessonPanel(toolWindow.disposable)
        val banner = ToolchainBanner()
        val root =
            JPanel(BorderLayout()).apply {
                add(banner, BorderLayout.NORTH)
                add(panel, BorderLayout.CENTER)
            }
        val content = ContentFactory.getInstance().createContent(root, "", false)
        toolWindow.contentManager.addContent(content)
        panel.onRunChecks { RunChecksTask.start(project, panel) }
        ApplicationManager.getApplication().executeOnPooledThread {
            try {
                loadFirstLesson(panel, banner)
            } catch (
                @Suppress("TooGenericExceptionCaught") e: RuntimeException,
            ) {
                panel.showMessage(e.message ?: "could not load the lesson")
            }
        }
    }

    /** Placeholder until the daily lesson is chosen elsewhere: the first lesson of the first course. */
    private fun loadFirstLesson(
        panel: LessonPanel,
        banner: ToolchainBanner,
    ) {
        val baseUrl = { LoopbackSettings.getInstance().apiBaseUrl }
        val content = ContentService(baseUrl, StoredTokenProvider(PasswordSafeTokenStore(), AuthClient(baseUrl)))
        val lesson =
            when (val courses = content.listCourses()) {
                is ContentResult.Failure -> return panel.showMessage(courses.message)
                is ContentResult.Success ->
                    courses.value.firstOrNull()?.let {
                        banner.check(it.language)
                        content.listLessons(it.id)
                    }
            }
        when (lesson) {
            null -> panel.showMessage("no courses yet")
            is ContentResult.Failure -> panel.showMessage(lesson.message)
            is ContentResult.Success ->
                lesson.value.firstOrNull()?.let { first ->
                    when (val full = content.getLesson(first.id)) {
                        is ContentResult.Failure -> panel.showMessage(full.message)
                        is ContentResult.Success -> panel.showLesson(full.value)
                    }
                } ?: panel.showMessage("no lessons yet")
        }
    }
}
