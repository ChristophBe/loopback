package dev.loopback

import com.intellij.ide.ui.LafManagerListener
import com.intellij.openapi.Disposable
import com.intellij.openapi.application.ApplicationManager
import com.intellij.ui.JBColor
import com.intellij.ui.components.JBScrollPane
import com.intellij.util.ui.HTMLEditorKitBuilder
import dev.loopback.api.model.Lesson
import java.awt.BorderLayout
import javax.swing.JEditorPane
import javax.swing.JPanel
import javax.swing.SwingUtilities

/** Shows one lesson as HTML and re-renders when the IDE theme changes. */
class LessonPanel(
    parent: Disposable,
) : JPanel(BorderLayout()) {
    private val pane =
        JEditorPane().apply {
            isEditable = false
            editorKit = HTMLEditorKitBuilder().withoutContentCss().build()
        }

    @Volatile
    private var view: (Boolean) -> String = { LessonHtml.message("loading lesson", it) }

    init {
        add(JBScrollPane(pane), BorderLayout.CENTER)
        ApplicationManager
            .getApplication()
            .messageBus
            .connect(parent)
            .subscribe(LafManagerListener.TOPIC, LafManagerListener { refresh() })
        refresh()
    }

    fun showLesson(lesson: Lesson) = show { LessonHtml.render(lesson, it) }

    fun showMessage(text: String) = show { LessonHtml.message(text, it) }

    private fun show(render: (Boolean) -> String) {
        view = render
        refresh()
    }

    private fun refresh() {
        SwingUtilities.invokeLater {
            pane.background = JBColor.PanelBackground
            pane.text = view(!JBColor.isBright())
            pane.caretPosition = 0
        }
    }
}
