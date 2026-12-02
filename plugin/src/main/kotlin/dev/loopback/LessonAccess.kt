package dev.loopback

import dev.loopback.api.model.Lesson
import dev.loopback.api.model.Progress

/** Whether the learner may open a lesson of the fixed path. */
sealed interface LessonAccess {
    /** [current] marks the first unfinished lesson; every other open lesson is finished and can be redone. */
    data class Open(
        val current: Boolean,
    ) : LessonAccess

    data class Locked(
        val reason: String,
    ) : LessonAccess
}

/** The lock rule of the fixed path: finished lessons and the next lesson are open, later ones are locked. */
object LessonPath {
    /** Returns the access of every lesson in [lessons], which must belong to one course, in path order. */
    fun access(
        lessons: List<Lesson>,
        progress: Progress,
    ): List<LessonAccess> {
        val course = lessons.firstOrNull()?.courseId
        val completed = progress.completedLessonIds.toSet()
        val courseProgress = progress.courses.firstOrNull { it.courseId == course }
        // A course that was never started has no entry: its first lesson is the next one.
        val nextIndex =
            when {
                courseProgress == null -> firstUnfinished(lessons, completed)
                courseProgress.nextLessonId == null -> lessons.size
                else ->
                    lessons.indexOfFirst { it.id == courseProgress.nextLessonId }.takeIf { it >= 0 }
                        ?: firstUnfinished(lessons, completed)
            }
        val next = lessons.getOrNull(nextIndex)
        return lessons.mapIndexed { index, lesson ->
            when {
                index <= nextIndex || lesson.id in completed -> LessonAccess.Open(current = index == nextIndex)
                else -> LessonAccess.Locked("finish lesson ${number(next)} first")
            }
        }
    }

    fun number(lesson: Lesson?): String = lesson?.let { "%02d".format(it.order) } ?: "??"

    private fun firstUnfinished(
        lessons: List<Lesson>,
        completed: Set<Int>,
    ): Int = lessons.indexOfFirst { it.id !in completed }.takeIf { it >= 0 } ?: lessons.size
}
