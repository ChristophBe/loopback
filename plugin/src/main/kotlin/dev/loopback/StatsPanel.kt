package dev.loopback

import com.intellij.ide.ui.LafManagerListener
import com.intellij.openapi.Disposable
import com.intellij.openapi.application.ApplicationManager
import com.intellij.ui.JBColor
import com.intellij.util.ui.HTMLEditorKitBuilder
import java.awt.BorderLayout
import javax.swing.JEditorPane
import javax.swing.JPanel
import javax.swing.SwingUtilities

/** Shows XP, level, streak and daily goal from `GET /me/stats`, or a short message instead of numbers. */
class StatsPanel(
    parent: Disposable,
    private val content: () -> ContentService,
) : JPanel(BorderLayout()) {
    private val pane =
        JEditorPane().apply {
            isEditable = false
            editorKit = HTMLEditorKitBuilder().withoutContentCss().build()
        }

    @Volatile
    private var view: (Boolean) -> String = { StatsHtml.message("loading stats", it) }

    /** Bumped per request so a slow, older answer never overwrites a newer one. */
    private var generation = 0

    init {
        add(pane, BorderLayout.CENTER)
        ApplicationManager
            .getApplication()
            .messageBus
            .connect(parent)
            .subscribe(LafManagerListener.TOPIC, LafManagerListener { render() })
        render()
    }

    /** Fetches the stats in the background and shows them; safe to call from any thread. */
    fun refresh() {
        val mine = synchronized(this) { ++generation }
        ApplicationManager.getApplication().executeOnPooledThread {
            val result =
                try {
                    fetch()
                } catch (
                    @Suppress("TooGenericExceptionCaught") e: RuntimeException,
                ) {
                    ContentResult.ServerError(0, e.message ?: "could not load stats")
                }
            val show = synchronized(this) { mine == generation }
            if (show) show(result)
        }
    }

    private fun fetch(): ContentResult<dev.loopback.api.model.Stats> = content().getMyStats()

    private fun show(result: ContentResult<dev.loopback.api.model.Stats>) {
        view =
            when (result) {
                is ContentResult.Success -> { dark -> StatsHtml.render(result.value, dark) }
                else -> { dark -> StatsHtml.message(messageFor(result), dark) }
            }
        render()
    }

    private fun render() {
        SwingUtilities.invokeLater {
            pane.background = JBColor.PanelBackground
            pane.text = view(!JBColor.isBright())
        }
    }

    companion object {
        /** The line shown in place of the numbers; never a stale value. */
        fun messageFor(result: ContentResult<*>): String =
            when (result) {
                is ContentResult.Unauthorized -> "sign in to see your xp"
                is ContentResult.Offline -> "offline · xp unavailable"
                is ContentResult.Failure -> "xp unavailable · ${result.message}"
                is ContentResult.Success -> ""
            }
    }
}
