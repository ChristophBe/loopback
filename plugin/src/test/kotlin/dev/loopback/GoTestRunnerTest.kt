package dev.loopback

import java.io.File
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertTrue

class GoTestRunnerTest {
    private class Recorded(
        private val jsonl: File,
    ) : ProcessExecutor {
        val commands = mutableListOf<Pair<List<String>, File>>()

        override fun execute(
            command: List<String>,
            workDir: File,
        ): ProcessOutput {
            commands.add(command to workDir)
            return ProcessOutput(if ("pass" in jsonl.name) 0 else 1, jsonl.readText(), "")
        }
    }

    private fun eachVersion(check: (case: String, Recorded) -> Unit) =
        RecordedFixtures.forEachVersion("go") { dir ->
            for (case in listOf("pass", "fail", "build-error")) check(case, Recorded(File(dir, "$case.jsonl")))
        }

    @Test
    fun runsGoTestJsonInTheProjectDirAndParsesTheOutput() =
        eachVersion { case, executor ->
            val project = File("some/project")

            val result = GoTestRunner(project, executor).run()

            assertEquals(listOf(listOf("go", "test", "-json", "./...") to project), executor.commands)
            assertEquals(case == "pass", result.passed)
            assertEquals(GoTestJsonParser.parse(executor.execute(emptyList(), project).stdout), result)
        }

    @Test
    fun aFailingRunKeepsExpectedAndGot() =
        eachVersion { case, executor ->
            if (case != "fail") return@eachVersion

            val first = GoTestRunner(File("."), executor).run().tests.first()

            assertEquals("TestParseSimpleString", first.name)
            assertEquals("\"+OK\\r\\n\"", first.expected)
        }

    @Test
    fun usesTheGivenGoExecutable() {
        val executor =
            ProcessExecutor { command, _ ->
                assertEquals("/opt/go", command[0])
                ProcessOutput(0, "", "")
            }

        assertFalse(GoTestRunner(File("."), executor, "/opt/go").run().passed)
    }

    @Test
    fun harnessReportsAProjectWithoutManifestAsJsonFailure() {
        val (json, passed) =
            CheckHarness.run(
                kotlin.io.path
                    .createTempDirectory()
                    .toFile(),
            )

        assertFalse(passed)
        assertTrue("\"passed\": false" in json && "no go.mod" in json)
    }
}
