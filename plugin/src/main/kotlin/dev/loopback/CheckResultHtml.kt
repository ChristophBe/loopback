package dev.loopback

import dev.loopback.api.model.CheckResultTestsInner.Status

/** Renders the brand CheckResult component for the tool window: one row per test, failing tests first. */
object CheckResultHtml {
    fun render(feedback: Feedback): String {
        val rows = feedback.rows.sortedBy { if (it.status == Status.fail) 0 else 1 }
        val next =
            when {
                feedback.passed -> "all checks pass."
                feedback.rows.any { it.name == CheckRunners.SETUP_ROW } -> "fix the project setup, then run again."
                else -> "fix the failing tests, then run checks again."
            }
        return "<h2>checks</h2>${rows.joinToString("") { row(it) }}<p class=\"muted\">→ $next</p>"
    }

    private fun row(row: FeedbackRow): String {
        val (css, tag) =
            when (row.status) {
                Status.pass -> "pass" to "✓ pass"
                Status.fail -> "fail" to "✗ fail"
                Status.hint -> "warn" to "! hint"
            }
        val detail = detail(row)
        val hint = row.hint?.let { "<div class=\"detail\"><b class=\"warn\">! hint</b> ${LessonHtml.escape(it)}</div>" }
        return "<table class=\"row $css\" cellspacing=\"0\" cellpadding=\"0\" width=\"100%\">" +
            "<tr><td class=\"tag\">$tag</td><td>${LessonHtml.escape(row.name)}</td></tr>" +
            "<tr><td></td><td>${detail.orEmpty()}${hint.orEmpty()}</td></tr></table>"
    }

    /** Expected and got on aligned lines, or the bare message for a row without an expectation (a build error). */
    private fun detail(row: FeedbackRow): String? =
        when {
            row.status == Status.pass -> null
            row.expected == null -> row.got?.let { "<div class=\"detail\">${block(it)}</div>" }
            row.expected == null -> "<div class=\"detail\">${block(row.got.orEmpty())}</div>"
            else ->
                "<div class=\"detail\">expected: ${block(row.expected)}<br>got:" +
                    "&nbsp;&nbsp;&nbsp;&nbsp;${block(row.got.orEmpty())}</div>"
        }

    private fun block(text: String): String =
        LessonHtml
            .escape(text.trimEnd())
            .replace("\t", "    ")
            .replace(" ", "&nbsp;")
            .replace("\n", "<br>")

    internal fun css(p: BrandPalette): String =
        """
        table.row { background-color: ${p.surface1}; margin-top: ${BrandTokens.SPACE_1}px; }
        table.row td { padding: ${BrandTokens.SPACE_1}px ${BrandTokens.SPACE_2}px; }
        table.fail { background-color: ${p.failSubtle}; }
        table.warn { background-color: ${p.warnSubtle}; }
        td.tag { font-size: ${BrandTokens.LABEL_SIZE}px; white-space: nowrap; }
        table.pass td.tag { color: ${p.accent}; }
        table.fail td.tag { color: ${p.fail}; }
        table.warn td.tag, b.warn { color: ${p.warn}; }
        div.detail { font-family: '${BrandTokens.FONT_MONO}', monospace; font-size: ${BrandTokens.CODE_SIZE}px; margin-top: ${BrandTokens.SPACE_1}px; }
        """.trimIndent()
}
