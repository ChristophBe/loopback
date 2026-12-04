package dev.loopback

import dev.loopback.api.model.CheckResult
import java.io.File

/** Runs `go test -json` in [projectDir] and parses the output with [GoTestJsonParser]. */
class GoTestRunner(
    private val projectDir: File,
    private val executor: ProcessExecutor = SystemProcessExecutor(),
    private val goExecutable: String = "go",
) : CheckRunner {
    override fun run(): CheckResult {
        val output = executor.execute(listOf(goExecutable, "test", "-json", "./..."), projectDir)
        return GoTestJsonParser.parse(output.stdout)
    }
}
