package dev.loopback

import com.sun.net.httpserver.HttpServer
import dev.loopback.api.model.CheckResult
import dev.loopback.api.model.CheckResultTestsInner
import dev.loopback.api.model.CheckResultTestsInner.Status
import java.net.InetSocketAddress
import kotlin.test.AfterTest
import kotlin.test.BeforeTest
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertIs
import kotlin.test.assertNull

class CompletionReporterTest {
    private class Seen(
        val path: String,
        val method: String,
        val key: String?,
        val zone: String?,
        val auth: String?,
        val body: String,
    )

    private lateinit var server: HttpServer
    private val seen = mutableListOf<Seen>()
    private val responses = ArrayDeque<Pair<Int, String>>()

    private val passed = CheckResult(true, listOf(CheckResultTestsInner("t", Status.pass)))
    private val completion = """{"lessonId":7,"completedAt":"2026-12-02T10:00:00Z"}"""

    @BeforeTest
    fun start() {
        server = HttpServer.create(InetSocketAddress("127.0.0.1", 0), 0)
        server.createContext("/") { ex ->
            val h = ex.requestHeaders
            seen +=
                Seen(
                    ex.requestURI.path,
                    ex.requestMethod,
                    h.getFirst("Idempotency-Key"),
                    h.getFirst("X-Time-Zone"),
                    h.getFirst("Authorization"),
                    ex.requestBody.readBytes().decodeToString(),
                )
            val (status, body) = responses.removeFirst()
            val bytes = body.toByteArray()
            ex.responseHeaders.add("Content-Type", "application/json")
            ex.sendResponseHeaders(status, bytes.size.toLong())
            ex.responseBody.use { it.write(bytes) }
        }
        server.start()
    }

    @AfterTest
    fun stop() = server.stop(0)

    private fun reporter(keys: List<String> = listOf("k1", "k2")): CompletionReporter {
        val queue = ArrayDeque(keys)
        val client =
            CompletionClient({ "http://127.0.0.1:${server.address.port}/api/v1" }, { "tok" }, { "Europe/Berlin" })
        return CompletionReporter(client, { queue.removeFirst() })
    }

    @Test
    fun `sends the result with the idempotency key, time zone and token`() {
        responses += 201 to completion
        val outcome = assertIs<ReportOutcome.Reported>(reporter().report(7, passed))
        assertEquals(7, outcome.completion.lessonId)
        val request = seen.single()
        assertEquals("POST", request.method)
        assertEquals("/api/v1/lessons/7/completions", request.path)
        assertEquals("k1", request.key)
        assertEquals("Europe/Berlin", request.zone)
        assertEquals("Bearer tok", request.auth)
        assertEquals(true, Regex("\"passed\":true").containsMatchIn(request.body))
    }

    @Test
    fun `retries the same run with the same key`() {
        responses += 503 to """{"error":"server_error"}"""
        responses += 200 to completion
        assertIs<ReportOutcome.Reported>(reporter().report(7, passed))
        assertEquals(listOf("k1", "k1"), seen.map { it.key })
    }

    @Test
    fun `stops retrying after the attempts and reports the failure`() {
        repeat(3) { responses += 500 to "{}" }
        assertIs<ReportOutcome.Failed>(reporter().report(7, passed))
        assertEquals(3, seen.size)
        assertEquals(setOf("k1"), seen.map { it.key }.toSet())
    }

    @Test
    fun `a 409 means an earlier lesson is unfinished and is not retried`() {
        responses += 409 to """{"error":"conflict","errorDescription":"finish lesson 6"}"""
        val outcome = assertIs<ReportOutcome.EarlierLessonUnfinished>(reporter().report(7, passed))
        assertEquals("finish lesson 6", outcome.message)
        assertEquals(1, seen.size)
    }

    @Test
    fun `a 401 asks for sign-in and is not retried`() {
        responses += 401 to """{"error":"unauthorized"}"""
        assertEquals(ReportOutcome.SignInRequired, reporter().report(7, passed))
        assertEquals(1, seen.size)
    }

    @Test
    fun `a failed run is not reported`() {
        assertNull(reporter().report(7, CheckResult(false, emptyList())))
        assertEquals(0, seen.size)
    }

    @Test
    fun `each run gets its own key`() {
        responses += 201 to completion
        responses += 201 to completion
        val reporter = reporter()
        reporter.report(7, passed)
        reporter.report(7, passed)
        assertEquals(listOf("k1", "k2"), seen.map { it.key })
    }
}
