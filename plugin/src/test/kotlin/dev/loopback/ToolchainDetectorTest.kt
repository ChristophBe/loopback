package dev.loopback

import dev.loopback.api.model.Language
import java.io.File
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertTrue

class ToolchainDetectorTest {
    private val calls = mutableListOf<List<String>>()

    private fun detector(
        installed: Map<String, File>,
        output: ProcessOutput = ProcessOutput(0, "go version go1.25.14 darwin/arm64\n", ""),
    ) = ToolchainDetector(
        { installed[it] },
        { command, _ ->
            calls += command
            output
        },
    )

    @Test
    fun `finds go and reports its version`() {
        val go = File("/fake/bin/go")
        val status = detector(mapOf("go" to go)).detect(Language.go)
        assertEquals(ToolchainStatus.Found(go, "go version go1.25.14 darwin/arm64"), status)
        assertEquals(listOf(listOf("/fake/bin/go", "version")), calls)
    }

    @Test
    fun `looks for cargo for a rust project`() {
        val cargo = File("/fake/bin/cargo")
        val status = detector(mapOf("cargo" to cargo), ProcessOutput(0, "cargo 1.90.0\n", "")).detect(Language.rust)
        assertEquals(ToolchainStatus.Found(cargo, "cargo 1.90.0"), status)
        assertEquals(listOf(listOf("/fake/bin/cargo", "--version")), calls)
    }

    @Test
    fun `reports go as missing and runs nothing`() {
        val status = detector(mapOf("cargo" to File("/fake/bin/cargo"))).detect(Language.go)
        assertEquals(ToolchainStatus.Missing(Language.go, "go"), status)
        assertTrue(calls.isEmpty())
    }

    @Test
    fun `reports cargo as missing when only go is installed`() {
        assertEquals(
            ToolchainStatus.Missing(Language.rust, "cargo"),
            detector(mapOf("go" to File("/fake/bin/go"))).detect(Language.rust),
        )
    }

    @Test
    fun `treats an executable whose version command fails as missing`() {
        val go = File("/fake/bin/go")
        val status = detector(mapOf("go" to go), ProcessOutput(1, "", "boom")).detect(Language.go)
        assertEquals(ToolchainStatus.Missing(Language.go, "go"), status)
    }

    @Test
    fun `treats an executable that cannot be started as missing`() {
        val detector =
            ToolchainDetector({ File("/fake/bin/$it") }, { _, _ -> throw java.io.IOException("exec format error") })
        assertEquals(ToolchainStatus.Missing(Language.go, "go"), detector.detect(Language.go))
    }

    @Test
    fun `path lookup finds an executable file and skips others`() {
        val dir =
            kotlin.io.path
                .createTempDirectory()
                .toFile()
        try {
            File(dir, "go").apply { writeText("x") }.setExecutable(true)
            File(dir, "cargo").writeText("x")
            val lookup = PathExecutableLookup(dir.path, emptyList(), windows = false)
            assertEquals(File(dir, "go"), lookup.find("go"))
            assertEquals(null, lookup.find("cargo"))
        } finally {
            dir.deleteRecursively()
        }
    }

    @Test
    fun `install instructions link to the official page and ask for no command`() {
        val html = ToolchainHtml.render(Language.rust, true)
        assertTrue(html.contains("https://rustup.rs"))
        assertTrue(html.contains("<b>! missing toolchain</b>"))
        assertEquals("https://go.dev/doc/install", ToolchainHelp.url(Language.go))
        assertFalse(ToolchainHelp.instructions(Language.go).contains("curl"))
    }
}
