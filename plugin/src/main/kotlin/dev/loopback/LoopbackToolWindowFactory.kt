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
        val navigator = LessonNavigator(project, panel)
        val baseUrl = { LoopbackSettings.getInstance().apiBaseUrl }
        val content by lazy {
            ContentService(baseUrl, StoredTokenProvider(PasswordSafeTokenStore(), AuthClient(baseUrl)))
        }
        val stats = StatsPanel(toolWindow.disposable) { content }
        val top =
            JPanel(BorderLayout()).apply {
                add(banner, BorderLayout.NORTH)
                add(navigator, BorderLayout.CENTER)
                add(stats, BorderLayout.SOUTH)
            }
        val root =
            JPanel(BorderLayout()).apply {
                add(top, BorderLayout.NORTH)
                add(panel, BorderLayout.CENTER)
            }
        val toolContent = ContentFactory.getInstance().createContent(root, "", false)
        toolWindow.contentManager.addContent(toolContent)
        panel.onRunChecks { RunChecksTask.start(project, panel, stats::refresh) }
        ApplicationManager.getApplication().executeOnPooledThread {
            try {
                stats.refresh()
                navigator.load(content, banner)
            } catch (
                @Suppress("TooGenericExceptionCaught") e: RuntimeException,
            ) {
                panel.showMessage(e.message ?: "could not load the lesson")
            }
        }
    }
}
