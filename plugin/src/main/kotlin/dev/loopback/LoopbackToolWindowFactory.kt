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
        val top =
            JPanel(BorderLayout()).apply {
                add(banner, BorderLayout.NORTH)
                add(navigator, BorderLayout.CENTER)
            }
        val root =
            JPanel(BorderLayout()).apply {
                add(top, BorderLayout.NORTH)
                add(panel, BorderLayout.CENTER)
            }
        val content = ContentFactory.getInstance().createContent(root, "", false)
        toolWindow.contentManager.addContent(content)
        panel.onRunChecks { RunChecksTask.start(project, panel) }
        ApplicationManager.getApplication().executeOnPooledThread {
            try {
                val baseUrl = { LoopbackSettings.getInstance().apiBaseUrl }
                val tokens = StoredTokenProvider(PasswordSafeTokenStore(), AuthClient(baseUrl))
                navigator.load(ContentService(baseUrl, tokens), banner)
            } catch (
                @Suppress("TooGenericExceptionCaught") e: RuntimeException,
            ) {
                panel.showMessage(e.message ?: "could not load the lesson")
            }
        }
    }
}
