package dev.loopback

import com.intellij.ide.BrowserUtil
import com.intellij.openapi.application.ApplicationManager
import com.intellij.ui.JBColor
import com.intellij.util.ui.HTMLEditorKitBuilder
import dev.loopback.api.model.Language
import java.awt.BorderLayout
import javax.swing.JButton
import javax.swing.JEditorPane
import javax.swing.JPanel
import javax.swing.SwingUtilities
import javax.swing.event.HyperlinkEvent

/** Shows install instructions with a link and a re-check button while the toolchain of [language] is missing. */
class ToolchainBanner(
    private val detector: ToolchainDetector = ToolchainDetector(),
) : JPanel(BorderLayout()) {
    private var language: Language? = null
    private var generation = 0
    private val pane =
        JEditorPane().apply {
            isEditable = false
            editorKit = HTMLEditorKitBuilder().withoutContentCss().build()
            addHyperlinkListener {
                val url = it.url
                if (it.eventType == HyperlinkEvent.EventType.ACTIVATED && url != null) {
                    BrowserUtil.browse(url.toString())
                }
            }
        }
    private val recheck = JButton("re-check").apply { addActionListener { language?.let(::check) } }

    init {
        add(pane, BorderLayout.CENTER)
        add(recheck, BorderLayout.EAST)
        isVisible = false
    }

    /** Detects off the UI thread and shows or hides the banner. */
    fun check(language: Language) {
        this.language = language
        val mine = ++generation
        recheck.isEnabled = false
        ApplicationManager.getApplication().executeOnPooledThread {
            val status = detector.detect(language)
            SwingUtilities.invokeLater {
                if (mine == generation) show(status)
            }
        }
    }

    private fun show(status: ToolchainStatus) {
        recheck.isEnabled = true
        isVisible = status is ToolchainStatus.Missing
        if (status is ToolchainStatus.Missing) {
            pane.background = JBColor.PanelBackground
            pane.text = ToolchainHtml.render(status.language, !JBColor.isBright())
        }
    }
}

/** The HTML of the install instructions, styled with the brand tokens. */
object ToolchainHtml {
    fun render(
        language: Language,
        isDark: Boolean,
    ): String {
        val url = LessonHtml.escape(ToolchainHelp.url(language))
        val text = LessonHtml.escape(ToolchainHelp.instructions(language))
        return LessonHtml.page(isDark, "<p><b>! missing toolchain</b></p><p>$text</p><p><a href=\"$url\">$url</a></p>")
    }
}
