package dev.loopback

import com.intellij.openapi.application.ApplicationManager
import com.intellij.openapi.fileChooser.FileChooser
import com.intellij.openapi.fileChooser.FileChooserDescriptorFactory
import com.intellij.openapi.project.Project
import dev.loopback.api.model.Lesson
import java.awt.FlowLayout
import java.nio.file.Path
import javax.swing.JButton
import javax.swing.JComboBox
import javax.swing.JLabel
import javax.swing.JPanel
import javax.swing.SwingUtilities

/**
 * Lets the learner open any finished lesson or the next one, and says why later lessons are locked.
 * The path is fixed, so a locked lesson is listed but never shown.
 */
class LessonNavigator(
    private val project: Project,
    private val panel: LessonPanel,
) : JPanel(FlowLayout(FlowLayout.LEFT)) {
    private class Entry(
        val lesson: Lesson,
        val access: LessonAccess,
    ) {
        override fun toString(): String {
            val number = LessonPath.number(lesson)
            return when (access) {
                is LessonAccess.Locked -> "_ lesson $number · ${lesson.title}"
                is LessonAccess.Open -> "${if (access.current) ">" else "✓"} lesson $number · ${lesson.title}"
            }
        }
    }

    private val picker = JComboBox<Entry>()
    private val apply = JButton("apply lesson").apply { isEnabled = false }
    private val status = JLabel()
    private var populating = false
    private var applying = false

    @Volatile private var language = ""
    private val flow =
        FirstLessonFlow(LoopbackSettings.getInstance(), ::chooseFolder)

    init {
        add(picker)
        add(apply)
        add(status)
        isVisible = false
        picker.addActionListener { if (!populating) select(picker.selectedItem as? Entry) }
        apply.addActionListener { applySelected() }
    }

    /** Shows the lessons of one course with their access, opening the current one. Call on the UI thread. */
    fun show(entries: List<Pair<Lesson, LessonAccess>>) {
        populating = true
        picker.removeAllItems()
        entries.forEach { (lesson, access) -> picker.addItem(Entry(lesson, access)) }
        val start = entries.indexOfFirst { (it.second as? LessonAccess.Open)?.current == true }
        val index = if (start >= 0) start else entries.lastIndex
        picker.selectedIndex = index
        populating = false
        isVisible = entries.isNotEmpty()
        select(picker.selectedItem as? Entry)
    }

    private fun select(entry: Entry?) {
        status.text = ""
        apply.isEnabled = false
        when (val access = entry?.access) {
            null -> Unit
            is LessonAccess.Locked ->
                panel.showMessage("lesson ${LessonPath.number(entry.lesson)} is locked · ${access.reason}")
            is LessonAccess.Open -> {
                panel.showLesson(entry.lesson)
                apply.isEnabled = !applying
            }
        }
    }

    private fun applySelected() {
        val entry = picker.selectedItem as? Entry ?: return
        if (language.isEmpty()) {
            status.text = "✗ the course is not loaded yet"
            return
        }
        apply.isEnabled = false
        applying = true
        ApplicationManager.getApplication().executeOnPooledThread {
            val text =
                try {
                    when (val outcome = flow.folderFor(language)) {
                        FolderOutcome.Cancelled -> "cancelled, nothing was written"
                        is FolderOutcome.Refused -> "✗ ${outcome.message}"
                        is FolderOutcome.Ready -> applyInto(entry.lesson, outcome.folder)
                    }
                } catch (
                    @Suppress("TooGenericExceptionCaught") e: Exception,
                ) {
                    "✗ ${e.message ?: "could not apply the lesson"}"
                }
            SwingUtilities.invokeLater {
                applying = false
                status.text = "lesson ${LessonPath.number(entry.lesson)}: $text"
                apply.isEnabled = (picker.selectedItem as? Entry)?.access is LessonAccess.Open
            }
        }
    }

    private fun applyInto(
        lesson: Lesson,
        folder: Path,
    ) = when (val result = LessonApplier.apply(lesson, folder)) {
        is ApplyResult.Applied -> "✓ applied ${result.files.size} files to $folder"
        is ApplyResult.Refused -> "✗ ${result.message}"
    }

    /** Asks for the folder on the UI thread; returns null when the learner cancels. */
    private fun chooseFolder(): Path? {
        var chosen: Path? = null
        ApplicationManager.getApplication().invokeAndWait {
            val descriptor =
                FileChooserDescriptorFactory
                    .createSingleFolderDescriptor()
                    .withTitle("Choose an empty folder for the lessons")
            chosen = FileChooser.chooseFile(descriptor, project, null)?.toNioPath()
        }
        return chosen
    }

    /** Loads the first course, its lessons and the learner's progress, then fills the picker. */
    fun load(
        content: ContentService,
        banner: ToolchainBanner,
    ) {
        when (val result = fetch(content, banner)) {
            is ContentResult.Failure -> panel.showMessage(result.message)
            is ContentResult.Success -> SwingUtilities.invokeLater { show(result.value) }
        }
    }

    private fun fetch(
        content: ContentService,
        banner: ToolchainBanner,
    ): ContentResult<List<Pair<Lesson, LessonAccess>>> =
        content.listCourses().then { courses ->
            val course = courses.firstOrNull() ?: return@then ContentResult.NotFound("no courses yet")
            language = course.language.value
            banner.check(course.language)
            content.listLessons(course.id).then { list ->
                val lessons = list.sortedBy { it.order }
                if (lessons.isEmpty()) {
                    ContentResult.NotFound("no lessons yet")
                } else {
                    content.getMyProgress().then { progress ->
                        ContentResult.Success(lessons.zip(LessonPath.access(lessons, progress)))
                    }
                }
            }
        }

    private fun <T, R> ContentResult<T>.then(next: (T) -> ContentResult<R>): ContentResult<R> =
        when (this) {
            is ContentResult.Failure -> this
            is ContentResult.Success -> next(value)
        }
}
