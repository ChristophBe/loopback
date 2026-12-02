package dev.loopback

import kotlin.test.Test
import kotlin.test.assertEquals

class StatsPanelTest {
    @Test
    fun `maps failures to a short message without numbers`() {
        assertEquals("sign in to see your xp", StatsPanel.messageFor(ContentResult.Unauthorized()))
        assertEquals("offline · xp unavailable", StatsPanel.messageFor(ContentResult.Offline("x")))
        assertEquals("xp unavailable · HTTP 500", StatsPanel.messageFor(ContentResult.ServerError(500, "HTTP 500")))
    }
}
