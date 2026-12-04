package dev.loopback

import java.nio.file.Files
import java.nio.file.Path

sealed interface FolderOutcome {
    data class Ready(
        val folder: Path,
    ) : FolderOutcome

    data object Cancelled : FolderOutcome

    data class Refused(
        val message: String,
    ) : FolderOutcome
}

/** Remembers the folder the learner chose for the lessons. */
interface FolderStore {
    var folder: String?

    /** The course language the template in [folder] was installed for. */
    var language: String?
}

/**
 * Decides where lessons are applied. The first time it asks the learner for a folder and installs the
 * template there; afterwards it returns the chosen folder. It has no IDE dependency, so it is unit tested.
 */
class FirstLessonFlow(
    private val store: FolderStore,
    private val choose: () -> Path?,
    private val install: (String, Path) -> InstallResult = TemplateInstaller::install,
) {
    fun folderFor(language: String): FolderOutcome {
        val saved =
            store.folder
                ?.takeIf { store.language == language }
                ?.let(Path::of)
                ?.takeIf(Files::isDirectory)
        val chosen = if (saved == null) choose() else null
        return when {
            saved != null -> FolderOutcome.Ready(saved)
            chosen == null -> FolderOutcome.Cancelled
            else -> installInto(language, chosen)
        }
    }

    private fun installInto(
        language: String,
        folder: Path,
    ): FolderOutcome =
        when (val result = install(language, folder)) {
            is InstallResult.Refused -> FolderOutcome.Refused(result.message)
            is InstallResult.Installed -> {
                store.folder = folder.toString()
                store.language = language
                FolderOutcome.Ready(folder)
            }
        }
}
