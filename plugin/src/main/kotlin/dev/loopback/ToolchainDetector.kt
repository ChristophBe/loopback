package dev.loopback

import dev.loopback.api.model.Language
import java.io.File

/** Seam for finding an executable by name, so detection can be tested without a real PATH. */
fun interface ExecutableLookup {
    fun find(name: String): File?
}

/** Looks for an executable in the directories of the PATH variable plus the usual install folders. */
class PathExecutableLookup(
    private val path: String = System.getenv("PATH").orEmpty(),
    private val extraDirs: List<File> = defaultDirs(),
    private val windows: Boolean = System.getProperty("os.name").orEmpty().startsWith("Windows"),
) : ExecutableLookup {
    override fun find(name: String): File? {
        val names = if (windows) listOf("$name.exe", "$name.cmd", name) else listOf(name)
        val dirs = path.split(File.pathSeparator).filter { it.isNotBlank() }.map(::File) + extraDirs
        return dirs.firstNotNullOfOrNull { dir ->
            names.map { File(dir, it) }.firstOrNull { it.isFile && it.canExecute() }
        }
    }

    companion object {
        /** IDEs started from a launcher often miss the shell PATH, so the default install folders are tried. */
        fun defaultDirs(): List<File> {
            val home = System.getProperty("user.home").orEmpty()
            return listOf(
                File("/usr/local/go/bin"),
                File("/opt/homebrew/bin"),
                File(home, "go/bin"),
                File(home, ".cargo/bin"),
            )
        }
    }
}

/** What detection found for one language. */
sealed interface ToolchainStatus {
    /** The executable [executable] was found and reported [version]. */
    data class Found(
        val executable: File,
        val version: String,
    ) : ToolchainStatus

    /** The executable [command] is not available or does not run. */
    data class Missing(
        val language: Language,
        val command: String,
    ) : ToolchainStatus
}

/**
 * Checks whether the toolchain of a language is available. It only looks up and asks for the version;
 * it never installs anything.
 */
class ToolchainDetector(
    private val lookup: ExecutableLookup = PathExecutableLookup(),
    private val executor: ProcessExecutor = SystemProcessExecutor(VERSION_TIMEOUT_SECONDS),
) {
    fun detect(language: Language): ToolchainStatus {
        val command = command(language)
        val executable = lookup.find(command)
        val version = executable?.let { readVersion(it, language) }
        return if (executable == null || version == null) {
            ToolchainStatus.Missing(language, command)
        } else {
            ToolchainStatus.Found(executable, version)
        }
    }

    /** The first line of the version output, or null if the command cannot be started or exits with an error. */
    private fun readVersion(
        executable: File,
        language: Language,
    ): String? =
        try {
            val out = executor.execute(listOf(executable.path, versionArg(language)), File(WORK_DIR))
            if (out.exitCode == 0) {
                out.stdout
                    .lineSequence()
                    .firstOrNull { it.isNotBlank() }
                    ?.trim()
                    .orEmpty()
            } else {
                null
            }
        } catch (
            @Suppress("SwallowedException") e: java.io.IOException,
        ) {
            null
        }

    companion object {
        private const val VERSION_TIMEOUT_SECONDS = 10L
        private val WORK_DIR = System.getProperty("java.io.tmpdir")

        fun command(language: Language) = if (language == Language.go) "go" else "cargo"

        private fun versionArg(language: Language) = if (language == Language.go) "version" else "--version"
    }
}

/** Install instructions for the tool window. They are text and a link; nothing is run. */
object ToolchainHelp {
    fun url(language: Language) = if (language == Language.go) "https://go.dev/doc/install" else "https://rustup.rs"

    fun instructions(language: Language): String =
        if (language == Language.go) {
            "Go is not installed. Install it from the page below, then restart the IDE if it still is not found."
        } else {
            "Rust (cargo) is not installed. Install it with rustup from the page below, " +
                "then restart the IDE if it still is not found."
        }
}
