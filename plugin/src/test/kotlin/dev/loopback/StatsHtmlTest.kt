package dev.loopback

import dev.loopback.api.model.DailyGoal
import dev.loopback.api.model.Stats
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertTrue

class StatsHtmlTest {
    private fun stats(
        into: Int = 40,
        next: Int = 100,
        done: Int = 1,
        target: Int = 2,
    ) = Stats(
        xp = 340,
        level = 3,
        xpIntoLevel = into,
        xpForNextLevel = next,
        streakDays = 7,
        dailyGoal = DailyGoal(done = done, target = target),
    )

    @Test
    fun `fills the share of the level rounded to 20 segments`() {
        assertEquals(8, StatsHtml.filledSegments(stats(40, 100)))
        assertEquals(0, StatsHtml.filledSegments(stats(0, 100)))
        assertEquals(20, StatsHtml.filledSegments(stats(500, 500)))
        assertEquals(0, StatsHtml.filledSegments(stats(5, 0)))
        assertEquals(19, StatsHtml.filledSegments(stats(99, 100)))
        val body = StatsHtml.body(stats(40, 100))
        assertEquals(8, Regex("class=\"on\"").findAll(body).count())
        assertEquals(12, Regex("class=\"off\"").findAll(body).count())
    }

    @Test
    fun `states the numbers in text`() {
        val body = StatsHtml.body(stats())
        assertTrue("level 3" in body)
        assertTrue("40 / 100 xp" in body)
        assertTrue("340 total" in body)
        assertTrue("7-day streak" in body)
        assertTrue("daily goal 1 / 2" in body)
        assertFalse("✓" in body)
    }

    @Test
    fun `marks a reached daily goal`() {
        assertTrue("✓ daily goal 2 / 2" in StatsHtml.body(stats(done = 2)))
    }

    @Test
    fun `no checkmark for a zero target`() {
        assertFalse("✓" in StatsHtml.body(stats(done = 0, target = 0)))
    }

    @Test
    fun `uses the palette of the theme`() {
        assertTrue(BrandTokens.dark.accent in StatsHtml.render(stats(), isDark = true))
        assertTrue(BrandTokens.light.accent in StatsHtml.render(stats(), isDark = false))
    }

    @Test
    fun `message shows no numbers and escapes text`() {
        val html = StatsHtml.message("offline <now>", isDark = true)
        assertTrue("offline &lt;now&gt;" in html)
        assertFalse("xp" in html.substringAfter("<body>"))
    }
}
