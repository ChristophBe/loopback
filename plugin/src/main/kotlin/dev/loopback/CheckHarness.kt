package dev.loopback

import com.google.gson.GsonBuilder
import java.io.File
import kotlin.system.exitProcess

/**
 * Command line harness: runs the checks of a project directory without the IDE and prints the `CheckResult` JSON.
 * The exit code is 0 when the checks passed, 1 when they failed and 2 when the arguments are wrong.
 */
object CheckHarness {
    private val gson = GsonBuilder().setPrettyPrinting().create()

    /** The `CheckResult` JSON of [projectDir] and whether the checks passed. */
    fun run(projectDir: File): Pair<String, Boolean> {
        val result = CheckRunners.run(projectDir)
        return gson.toJson(result) to result.passed
    }

    @JvmStatic
    fun main(args: Array<String>) {
        val dir = args.singleOrNull()?.let(::File)
        if (dir == null || !dir.isDirectory) {
            System.err.println("usage: CheckHarness <project directory with go.mod or Cargo.toml>")
            exitProcess(2)
        }
        val (json, passed) = run(dir)
        println(json)
        exitProcess(if (passed) 0 else 1)
    }
}
