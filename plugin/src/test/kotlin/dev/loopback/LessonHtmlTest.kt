package dev.loopback

import com.google.gson.JsonParser
import dev.loopback.api.model.Lesson
import java.io.File
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertTrue

class LessonHtmlTest {
    private fun lesson(
        body: String,
        hints: List<String> = emptyList(),
    ) = sampleLesson(body, hints)

    companion object {
        fun sampleLesson(
            body: String = "body",
            hints: List<String> = emptyList(),
        ) = Lesson(
            id = 1,
            courseId = 1,
            slug = "parse",
            order = 4,
            title = "Parse <simple> strings",
            minutes = 5,
            xp = 20,
            body = body,
            ownedFiles = emptyList(),
            starterFiles = emptyMap(),
            testFiles = emptyMap(),
            hints = hints,
            failureExplanations = emptyMap(),
        )
    }

    @Test
    fun `headings become h tags`() {
        val html = LessonHtml.markdown("# One\n\n## Two\n")
        assertTrue("<h1" in html && ">One</h1>" in html, html)
        assertTrue("<h2" in html && ">Two</h2>" in html, html)
    }

    @Test
    fun `lists become ul and ol`() {
        val html = LessonHtml.markdown("- a\n- b\n\n1. x\n2. y\n")
        assertTrue("<ul>" in html && "<li>" in html, html)
        assertTrue("<ol>" in html, html)
    }

    @Test
    fun `inline code and emphasis render`() {
        val html = LessonHtml.markdown("Return `+OK\\r\\n` on **success**.")
        assertTrue("<code>" in html, html)
        assertTrue("<strong>success</strong>" in html, html)
    }

    @Test
    fun `fenced code block has a numbered gutter and escaped source`() {
        val html = LessonHtml.markdown("```go\nfunc a() {\n    x := 1 < 2 && true\n}\n```\n")
        assertTrue("<td class=\"no\">1</td>" in html && "<td class=\"no\">3</td>" in html, html)
        assertFalse("<td class=\"no\">4</td>" in html, html)
        assertTrue("x&nbsp;:=&nbsp;1&nbsp;&lt;&nbsp;2&nbsp;&amp;&amp;&nbsp;true" in html, html)
        assertFalse("```" in html, html)
    }

    @Test
    fun `indented code block renders as code`() {
        val html = LessonHtml.markdown("text\n\n    let x = 1;\n")
        assertTrue("class=\"code\"" in html && "let&nbsp;x&nbsp;=&nbsp;1;" in html, html)
    }

    @Test
    fun `raw html is shown as text`() {
        val html = LessonHtml.markdown("<img src=\"http://x/y.png\">\n\ntext <b>bold</b>\n")
        assertFalse("<img" in html || "<b>" in html, html)
        assertTrue("&lt;img" in html, html)
    }

    @Test
    fun `lesson page shows meta line, escaped title, body and hints`() {
        val html = LessonHtml.render(lesson("Body text", listOf("Try `strings.Cut`")), isDark = true)
        assertTrue("lesson 04 · 5 min · 20 xp" in html, html)
        assertTrue("Parse &lt;simple&gt; strings" in html, html)
        assertTrue("Body text" in html, html)
        assertTrue("class=\"hint\"><div><b>! hint</b></div>" in html && "<code>strings.Cut</code>" in html, html)
    }

    @Test
    fun `markdown images are shown as text and never loaded`() {
        val html = LessonHtml.markdown("![x](http://host/pixel.png)")
        assertFalse("<img" in html, html)
        assertTrue("pixel.png" in html, html)
    }

    @Test
    fun `tabs in code are expanded`() {
        assertTrue("&nbsp;&nbsp;&nbsp;&nbsp;x" in LessonHtml.codeBlock(listOf("\tx")))
    }

    @Test
    fun `lesson without hints has no hint rows`() {
        assertFalse("class=\"hint\"" in LessonHtml.render(lesson("b"), isDark = true))
    }

    @Test
    fun `dark and light pages use their own palette`() {
        val dark = LessonHtml.render(lesson("b"), isDark = true)
        val light = LessonHtml.render(lesson("b"), isDark = false)
        assertTrue(BrandTokens.dark.surface0 in dark && BrandTokens.light.surface0 !in dark)
        assertTrue(BrandTokens.light.surface0 in light && BrandTokens.dark.surface0 !in light)
    }

    @Test
    fun `message page escapes its text`() {
        assertTrue("connection &lt;refused&gt;" in LessonHtml.message("connection <refused>", isDark = false))
    }

    @Test
    fun `brand constants match brand tokens json`() {
        val file = listOf("../brand/tokens.json", "brand/tokens.json").map(::File).first { it.exists() }
        val tokens =
            JsonParser
                .parseString(file.readText())
                .asJsonObject
                .getAsJsonObject("color")
                .getAsJsonArray("tokens")
                .associate { it.asJsonObject["name"].asString to it.asJsonObject["value"] }

        fun color(
            name: String,
            theme: String,
        ) = tokens.getValue(name).asJsonObject[theme].asString

        for ((theme, p) in listOf("dark" to BrandTokens.dark, "light" to BrandTokens.light)) {
            val expected =
                mapOf(
                    "surface-0" to p.surface0,
                    "surface-1" to p.surface1,
                    "surface-2" to p.surface2,
                    "line" to p.line,
                    "ink" to p.ink,
                    "ink-muted" to p.inkMuted,
                    "accent" to p.accent,
                    "fail-subtle" to p.failSubtle,
                    "fail" to p.fail,
                    "warn" to p.warn,
                    "warn-subtle" to p.warnSubtle,
                    "syn-keyword" to p.synKeyword,
                    "syn-string" to p.synString,
                    "syn-function" to p.synFunction,
                    "syn-number" to p.synNumber,
                    "syn-comment" to p.synComment,
                )
            for ((name, value) in expected) assertEquals(color(name, theme), value, "$theme $name")
        }
    }
}
