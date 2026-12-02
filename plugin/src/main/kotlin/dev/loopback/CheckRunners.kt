package dev.loopback

import dev.loopback.api.model.CheckResult
import dev.loopback.api.model.CheckResultTestsInner
import dev.loopback.api.model.CheckResultTestsInner.Status
import java.io.File

/** Picks the [CheckRunner] for a project directory from its manifest file. */
object CheckRunners {
    /** Name of the row that reports a problem that is not a test, such as a missing toolchain. */
    const val SETUP_ROW = "checks"

    /** Null when [projectDir] holds neither a `go.mod` nor a `Cargo.toml`. */
    fun forProject(projectDir: File): CheckRunner? =
        when {
            File(projectDir, "go.mod").isFile -> GoTestRunner(projectDir)
            File(projectDir, "Cargo.toml").isFile -> CargoTestRunner(projectDir)
            else -> null
        }

    /** Runs the checks of [projectDir]. A failure to run them becomes one `fail` row, so the UI shows it. */
    fun run(projectDir: File?): CheckResult {
        val runner = projectDir?.let(::forProject) ?: return setupFailure("no go.mod or Cargo.toml in the project")
        return try {
            runner.run()
        } catch (
            @Suppress("TooGenericExceptionCaught") e: Exception,
        ) {
            setupFailure(e.message ?: "could not run the checks")
        }
    }

    private fun setupFailure(message: String): CheckResult {
        val row = CheckResultTestsInner(SETUP_ROW, Status.fail, got = message)
        return CheckResult(false, listOf(row))
    }
}
