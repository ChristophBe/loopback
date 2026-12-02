package dev.loopback

import dev.loopback.api.model.Lesson
import java.io.IOException
import java.nio.file.Files
import java.nio.file.InvalidPathException
import java.nio.file.Path

sealed interface ApplyResult {
    data class Applied(
        val files: List<String>,
    ) : ApplyResult

    data class Refused(
        val message: String,
    ) : ApplyResult
}

/** Writes a lesson's starter and test files into the project and touches only the files the lesson owns. */
object LessonApplier {
    fun apply(
        lesson: Lesson,
        project: Path,
    ): ApplyResult {
        val root = project.toAbsolutePath().normalize()
        return try {
            applyTo(lesson, root)
        } catch (e: InvalidPathException) {
            ApplyResult.Refused("Invalid path in lesson: ${e.message}")
        }
    }

    private fun applyTo(
        lesson: Lesson,
        root: Path,
    ): ApplyResult {
        val owned = lesson.ownedFiles.toSet()
        // Test files win over starter files when both name the same path.
        val files = (lesson.starterFiles + lesson.testFiles).filterKeys { it in owned }
        val targets = files.mapKeys { (path, _) -> root.resolve(path).normalize() }
        val outside = targets.keys.firstOrNull { escapes(root, it) }
        return if (outside != null) {
            ApplyResult.Refused("$outside is outside the project folder.")
        } else {
            write(root, targets)
        }
    }

    private fun escapes(
        root: Path,
        dest: Path,
    ): Boolean {
        if (!dest.startsWith(root) || dest == root) return true
        // Resolve symlinks of the deepest existing ancestor so a link inside the project cannot lead out.
        val existing = generateSequence(dest) { it.parent }.first { Files.exists(it) }
        return !existing.toRealPath().startsWith(root.toRealPath())
    }

    private fun write(
        root: Path,
        targets: Map<Path, String>,
    ): ApplyResult =
        try {
            targets.forEach { (dest, content) ->
                Files.createDirectories(dest.parent)
                Files.writeString(dest, content)
            }
            ApplyResult.Applied(targets.keys.map { root.relativize(it).toString() }.sorted())
        } catch (e: IOException) {
            ApplyResult.Refused("Could not write all lesson files, some may have been written: ${e.message}")
        }
}
