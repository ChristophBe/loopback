package dev.loopback

import dev.loopback.api.model.Lesson
import java.nio.file.Files
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertIs

class LessonApplierTest {
    private fun lesson(
        owned: List<String>,
        starter: Map<String, String> = emptyMap(),
        tests: Map<String, String> = emptyMap(),
    ) = Lesson(
        id = 1,
        courseId = 1,
        slug = "l",
        order = 1,
        title = "L",
        minutes = 5,
        xp = 10,
        body = "",
        ownedFiles = owned,
        starterFiles = starter,
        testFiles = tests,
        hints = emptyList(),
        failureExplanations = emptyMap(),
    )

    @Test
    fun writesStarterAndTestFilesAndOverwritesOwnedOnes() {
        val dir = Files.createTempDirectory("loopback-apply")
        Files.writeString(dir.resolve("a.go"), "old")
        val result =
            LessonApplier.apply(
                lesson(listOf("a.go", "sub/a_test.go"), mapOf("a.go" to "new"), mapOf("sub/a_test.go" to "test")),
                dir,
            )
        assertEquals(ApplyResult.Applied(listOf("a.go", "sub/a_test.go")), result)
        assertEquals("new", Files.readString(dir.resolve("a.go")))
        assertEquals("test", Files.readString(dir.resolve("sub/a_test.go")))
    }

    @Test
    fun leavesFilesThatAreNotOwnedUntouched() {
        val dir = Files.createTempDirectory("loopback-apply")
        Files.writeString(dir.resolve("mine.go"), "mine")
        val result =
            LessonApplier.apply(
                lesson(listOf("a.go"), mapOf("a.go" to "x", "mine.go" to "clobber", "other.go" to "y")),
                dir,
            )
        assertEquals(ApplyResult.Applied(listOf("a.go")), result)
        assertEquals("mine", Files.readString(dir.resolve("mine.go")))
        assertFalse(Files.exists(dir.resolve("other.go")))
    }

    @Test
    fun rejectsPathOutsideProjectAndWritesNothing() {
        val parent = Files.createTempDirectory("loopback-apply")
        val project = Files.createDirectory(parent.resolve("project"))
        val result =
            LessonApplier.apply(
                lesson(listOf("ok.go", "../evil.go"), mapOf("ok.go" to "x", "../evil.go" to "y")),
                project,
            )
        assertIs<ApplyResult.Refused>(result)
        assertFalse(Files.exists(parent.resolve("evil.go")))
        assertFalse(Files.exists(project.resolve("ok.go")))
    }

    @Test
    fun rejectsAbsolutePath() {
        val dir = Files.createTempDirectory("loopback-apply")
        val outside = Files.createTempDirectory("loopback-other").resolve("x.go")
        val result = LessonApplier.apply(lesson(listOf("$outside"), mapOf("$outside" to "y")), dir)
        assertIs<ApplyResult.Refused>(result)
        assertFalse(Files.exists(outside))
    }

    @Test
    fun refusesWhenTargetCannotBeWritten() {
        val dir = Files.createTempDirectory("loopback-apply")
        Files.createDirectory(dir.resolve("a.go"))
        assertIs<ApplyResult.Refused>(LessonApplier.apply(lesson(listOf("a.go"), mapOf("a.go" to "x")), dir))
    }

    @Test
    fun testFileWinsOverStarterFileForTheSamePath() {
        val dir = Files.createTempDirectory("loopback-apply")
        LessonApplier.apply(lesson(listOf("a.go"), mapOf("a.go" to "starter"), mapOf("a.go" to "test")), dir)
        assertEquals("test", Files.readString(dir.resolve("a.go")))
    }

    @Test
    fun rejectsSymlinkLeadingOutOfProject() {
        val outside = Files.createTempDirectory("loopback-outside")
        val dir = Files.createTempDirectory("loopback-apply")
        Files.createSymbolicLink(dir.resolve("link"), outside)
        val result = LessonApplier.apply(lesson(listOf("link/x.go"), mapOf("link/x.go" to "y")), dir)
        assertIs<ApplyResult.Refused>(result)
        assertFalse(Files.exists(outside.resolve("x.go")))
    }

    @Test
    fun refusesInvalidPathInsteadOfThrowing() {
        val dir = Files.createTempDirectory("loopback-apply")
        val bad = "a\u0000.go"
        assertIs<ApplyResult.Refused>(LessonApplier.apply(lesson(listOf(bad), mapOf(bad to "y")), dir))
    }
}
