package dev.loopback

import dev.loopback.api.model.CheckResult
import dev.loopback.api.model.CheckResultTestsInner
import dev.loopback.api.model.CheckResultTestsInner.Status
import java.io.File
import kotlin.io.path.createTempDirectory
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertNull
import kotlin.test.assertTrue

class CheckResultHtmlTest {
    private val lesson =
        LessonHints(listOf("Look at the prefix."), mapOf("TestParse" to "Keep the + prefix."))

    private fun render(vararg tests: CheckResultTestsInner): String {
        val result = CheckResult(tests.none { it.status == Status.fail }, tests.toList())
        return CheckResultHtml.render(FeedbackMapper.map(result, lesson))
    }

    @Test
    fun `failing rows come first and show expected and got`() {
        val html =
            render(
                CheckResultTestsInner("TestOk", Status.pass),
                CheckResultTestsInner("TestParse", Status.fail, expected = "+OK", got = "OK"),
            )
        assertTrue(html.indexOf("TestParse") < html.indexOf("TestOk"), html)
        assertTrue("✗ fail" in html && "✓ pass" in html, html)
        assertTrue("expected: +OK" in html && "got:&nbsp;&nbsp;&nbsp;&nbsp;OK" in html, html)
    }

    @Test
    fun `the hint of a failing test is shown with the hint glyph`() {
        val html = render(CheckResultTestsInner("TestParse", Status.fail, expected = "a", got = "b"))
        assertTrue("! hint" in html && "Keep the + prefix." in html, html)
        assertTrue("fix the failing tests" in html, html)
    }

    @Test
    fun `a build error shows the compiler message with its lines`() {
        val html = render(CheckResultTestsInner("build", Status.fail, got = "./a.go:3:1: undefined: x\n  y <z>"))
        assertTrue("./a.go:3:1:&nbsp;undefined:&nbsp;x<br>" in html, html)
        assertTrue("&lt;z&gt;" in html, html)
        assertFalse("expected:" in html, html)
    }

    @Test
    fun `a passing run says so and shows no failure markup`() {
        val html = render(CheckResultTestsInner("TestOk", Status.pass))
        assertTrue("all checks pass." in html, html)
        assertFalse("✗" in html || "class=\"detail\"" in html, html)
    }

    @Test
    fun `the page shows the check rows and replaces the lesson hints after a failed run`() {
        val lessonModel = LessonHtmlTest.sampleLesson(hints = listOf("Look at the prefix."))
        val failed = FeedbackMapper.map(CheckResult(false, listOf(CheckResultTestsInner("T", Status.fail))), lesson)
        val passed = FeedbackMapper.map(CheckResult(true, listOf(CheckResultTestsInner("T", Status.pass))), lesson)

        assertTrue("class=\"row fail\"" in LessonHtml.render(lessonModel, true, failed))
        assertTrue("Look at the prefix." in LessonHtml.render(lessonModel, true, failed))
        assertFalse("Look at the prefix." in LessonHtml.render(lessonModel, true, passed))
    }

    @Test
    fun `css uses the palette of the theme`() {
        assertTrue(BrandTokens.dark.failSubtle in CheckResultHtml.css(BrandTokens.dark))
        assertTrue(BrandTokens.light.failSubtle in CheckResultHtml.css(BrandTokens.light))
        assertTrue(BrandTokens.light.fail in LessonHtml.render(LessonHtmlTest.sampleLesson(), false))
    }

    @Test
    fun `the runner is chosen by the manifest file`() {
        val dir = createTempDirectory().toFile()
        assertNull(CheckRunners.forProject(dir))
        File(dir, "go.mod").writeText("module x")
        assertTrue(CheckRunners.forProject(dir) is GoTestRunner)
        File(dir, "go.mod").delete()
        File(dir, "Cargo.toml").writeText("")
        assertTrue(CheckRunners.forProject(dir) is CargoTestRunner)
    }

    @Test
    fun `a project without a manifest or a missing project fails with one row`() {
        val result = CheckRunners.run(createTempDirectory().toFile())
        assertFalse(result.passed)
        assertEquals(CheckRunners.SETUP_ROW, result.tests.single().name)
        assertFalse(CheckRunners.run(null).passed)
    }
}
