package dev.loopback

import com.intellij.openapi.application.ApplicationManager
import com.intellij.openapi.project.DumbAware
import com.intellij.openapi.project.Project
import com.intellij.openapi.wm.ToolWindow
import com.intellij.openapi.wm.ToolWindowFactory
import com.intellij.ui.content.ContentFactory

class LoopbackToolWindowFactory :
    ToolWindowFactory,
    DumbAware {
    override fun createToolWindowContent(
        project: Project,
        toolWindow: ToolWindow,
    ) {
        val panel = LessonPanel(toolWindow.disposable)
        val content = ContentFactory.getInstance().createContent(panel, "", false)
        toolWindow.contentManager.addContent(content)
        panel.onRunChecks { RunChecksTask.start(project, panel) }
        ApplicationManager.getApplication().executeOnPooledThread {
            try {
                loadFirstLesson(panel)
            } catch (
                @Suppress("TooGenericExceptionCaught") e: RuntimeException,
            ) {
                panel.showMessage(e.message ?: "could not load the lesson")
            }
        }
    }

    /** Placeholder until the daily lesson is chosen elsewhere: the first lesson of the first course. */
    private fun loadFirstLesson(panel: LessonPanel) {
        val content = ContentService({ LoopbackSettings.getInstance().apiBaseUrl }, { null })
        val lesson =
            when (val courses = content.listCourses()) {
                is ContentResult.Failure -> return panel.showMessage(courses.message)
                is ContentResult.Success -> courses.value.firstOrNull()?.let { content.listLessons(it.id) }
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
