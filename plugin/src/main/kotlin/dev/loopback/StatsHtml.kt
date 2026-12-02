package dev.loopback

import dev.loopback.api.model.Stats
import kotlin.math.roundToInt

/** Renders the learner's stats as the brand XpBar and StreakChip, for the HTML pane above the lesson. */
object StatsHtml {
    const val SEGMENTS = 20

    /** Segments filled for the share of XP earned in the level: round(xp / next-level xp * 20). */
    fun filledSegments(stats: Stats): Int {
        if (stats.xpForNextLevel <= 0) return 0
        val rounded = (stats.xpIntoLevel.toDouble() / stats.xpForNextLevel * SEGMENTS).roundToInt()
        // Only a finished level fills every segment.
        val most = if (stats.xpIntoLevel < stats.xpForNextLevel) SEGMENTS - 1 else SEGMENTS
        return rounded.coerceIn(0, most)
    }

    fun render(
        stats: Stats,
        isDark: Boolean,
    ): String = page(isDark, body(stats))

    /** A short status line instead of numbers, for offline, signed-out and failure states. */
    fun message(
        text: String,
        isDark: Boolean,
    ): String = page(isDark, "<div class=\"muted\">$ ${LessonHtml.escape(text)}</div>")

    internal fun body(stats: Stats): String {
        val on = filledSegments(stats)
        val cells = (0 until SEGMENTS).joinToString("") { "<td class=\"${if (it < on) "on" else "off"}\">&nbsp;</td>" }
        val goal = stats.dailyGoal
        val goalMark = if (goal.target > 0 && goal.done >= goal.target) "✓ " else ""
        return "<div class=\"label\">level ${stats.level}</div>" +
            "<table class=\"bar\" cellspacing=\"2\" cellpadding=\"0\"><tr>$cells</tr></table>" +
            "<div>${stats.xpIntoLevel} / ${stats.xpForNextLevel} xp · ${stats.xp} total</div>" +
            "<div class=\"label\"><span class=\"chip\">&nbsp;${streak(stats.streakDays)}&nbsp;</span>" +
            " · ${goalMark}daily goal ${goal.done} / ${goal.target}</div>"
    }

    private fun streak(days: Int): String = "$days-day streak"

    internal fun css(p: BrandPalette): String =
        """
        body { font-family: '${BrandTokens.FONT_MONO}', monospace; font-size: ${BrandTokens.BODY_SIZE}px;
               color: ${p.ink}; background-color: ${p.surface0}; margin: ${BrandTokens.SPACE_2}px
               ${BrandTokens.SPACE_4}px; }
        .label { font-size: ${BrandTokens.LABEL_SIZE}px; color: ${p.inkMuted}; }
        .muted { color: ${p.inkMuted}; }
        table.bar { margin-top: ${BrandTokens.SPACE_1}px; margin-bottom: ${BrandTokens.SPACE_1}px; }
        td.on { background-color: ${p.accent}; font-size: ${BrandTokens.LABEL_SIZE}px; }
        td.off { background-color: ${p.surface2}; font-size: ${BrandTokens.LABEL_SIZE}px; }
        .chip { background-color: ${p.surface2}; color: ${p.accent}; }
        """.trimIndent()

    private fun page(
        isDark: Boolean,
        body: String,
    ): String = "<html><head><style>${css(BrandTokens.palette(isDark))}</style></head><body>$body</body></html>"
}
