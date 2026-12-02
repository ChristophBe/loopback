package dev.loopback

import dev.loopback.api.model.CourseProgress
import dev.loopback.api.model.Lesson
import dev.loopback.api.model.Progress
import kotlin.test.Test
import kotlin.test.assertEquals

class LessonPathTest {
    private fun lesson(order: Int) =
        Lesson(
            id = order * 10,
            courseId = 1,
            slug = "l$order",
            order = order,
            title = "T$order",
            minutes = 5,
            xp = 10,
            body = "",
            ownedFiles = emptyList(),
            starterFiles = emptyMap(),
            testFiles = emptyMap(),
            hints = emptyList(),
            failureExplanations = emptyMap(),
        )

    private val lessons = (1..4).map(::lesson)

    private fun progress(
        next: Int?,
        done: List<Int>,
    ) = Progress(
        courses =
            listOf(
                CourseProgress(courseId = 1, nextLessonId = next, completedLessons = done.size, totalLessons = 4),
            ),
        completedLessonIds = done,
    )

    @Test
    fun `finished lessons and the next lesson are open, later ones are locked`() {
        val access = LessonPath.access(lessons, progress(next = 30, done = listOf(10, 20)))
        assertEquals(
            listOf(
                LessonAccess.Open(current = false),
                LessonAccess.Open(current = false),
                LessonAccess.Open(current = true),
                LessonAccess.Locked("finish lesson 03 first"),
            ),
            access,
        )
    }

    @Test
    fun `a finished course opens every lesson`() {
        val access = LessonPath.access(lessons, progress(next = null, done = listOf(10, 20, 30, 40)))
        assertEquals(List(4) { LessonAccess.Open(current = false) }, access)
    }

    @Test
    fun `a course that was never started opens only its first lesson`() {
        val access = LessonPath.access(lessons, Progress(courses = emptyList(), completedLessonIds = emptyList()))
        assertEquals(LessonAccess.Open(current = true), access[0])
        assertEquals(List(3) { LessonAccess.Locked("finish lesson 01 first") }, access.drop(1))
    }

    @Test
    fun `an unknown next lesson falls back to the first unfinished one`() {
        val access = LessonPath.access(lessons, progress(next = 999, done = listOf(10)))
        assertEquals(LessonAccess.Open(current = true), access[1])
        assertEquals(LessonAccess.Locked("finish lesson 02 first"), access[2])
    }

    @Test
    fun `no lessons gives no access`() {
        assertEquals(emptyList(), LessonPath.access(emptyList(), progress(next = null, done = emptyList())))
    }
}
