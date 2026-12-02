package dev.loopback

import com.intellij.ide.ui.LafManagerListener
import com.intellij.openapi.Disposable
import com.intellij.openapi.application.ApplicationManager
import com.intellij.ui.JBColor
import com.intellij.ui.components.JBScrollPane
import com.intellij.util.ui.HTMLEditorKitBuilder
import dev.loopback.api.model.Lesson
import java.awt.BorderLayout
import java.awt.FlowLayout
import javax.swing.JButton
import javax.swing.JEditorPane
import javax.swing.JPanel
import javax.swing.SwingUtilities

/** Shows one lesson as HTML and re-renders when the IDE theme changes. */
class LessonPanel(
    parent: Disposable,
) : JPanel(BorderLayout()) {
    /** The lesson on screen, null while loading or after a message. */
    @Volatile
    var lesson: Lesson? = null
        private set

    private val runButton = JButton("run checks").apply { isEnabled = false }

    private val pane =
        JEditorPane().apply {
            isEditable = false
            editorKit = HTMLEditorKitBuilder().withoutContentCss().build()
        }

    @Volatile
    private var view: (Boolean) -> String = { LessonHtml.message("loading lesson", it) }

    init {
        add(JBScrollPane(pane), BorderLayout.CENTER)
        add(JPanel(FlowLayout(FlowLayout.LEFT)).apply { add(runButton) }, BorderLayout.SOUTH)
        ApplicationManager
            .getApplication()
            .messageBus
            .connect(parent)
            .subscribe(LafManagerListener.TOPIC, LafManagerListener { refresh() })
        refresh()
    }

    /** Called on the UI thread when the learner presses `run checks`. */
    fun onRunChecks(action: () -> Unit) =
        runButton.addActionListener {
            runButton.isEnabled = false
            action()
        }

    /** Enables the button between runs; safe to call from any thread. */
    fun setRunning(running: Boolean) = SwingUtilities.invokeLater { runButton.isEnabled = !running && lesson != null }

    fun showLesson(lesson: Lesson) {
        this.lesson = lesson
        setRunning(false)
        show { LessonHtml.render(lesson, it) }
    }

    /** Shows the lesson again with the rows of the last run. */
    fun showFeedback(
        lesson: Lesson,
        feedback: Feedback,
    ) = show { LessonHtml.render(lesson, it, feedback) }

    fun showMessage(text: String) {
        lesson = null
        setRunning(false)
        show { LessonHtml.message(text, it) }
    }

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
