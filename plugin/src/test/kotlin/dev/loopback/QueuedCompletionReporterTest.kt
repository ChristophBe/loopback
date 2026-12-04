package dev.loopback

import com.sun.net.httpserver.HttpServer
import dev.loopback.api.model.CheckResult
import dev.loopback.api.model.CheckResultTestsInner
import dev.loopback.api.model.CheckResultTestsInner.Status
import java.net.InetSocketAddress
import java.nio.file.Files
import java.nio.file.Path
import kotlin.test.AfterTest
import kotlin.test.BeforeTest
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertIs
import kotlin.test.assertNull
import kotlin.test.assertTrue

class QueuedCompletionReporterTest {
    private lateinit var server: HttpServer
    private lateinit var dir: Path
    private val seen = mutableListOf<Pair<String, String?>>()
    private val answers = ArrayDeque<Int>()
    private val events = mutableListOf<FlushEvent>()
    private val zones = mutableListOf<String?>()
    private var clientZone = "Europe/Berlin"
    private var captureZone = "Europe/Berlin"

    private val passed = CheckResult(true, listOf(CheckResultTestsInner("t", Status.pass)))
    private val completion = """{"lessonId":7,"completedAt":"2026-12-02T10:00:00Z"}"""

    @BeforeTest
    fun start() {
        dir = Files.createTempDirectory("loopback-queue")
        server = HttpServer.create(InetSocketAddress("127.0.0.1", 0), 0)
        server.createContext("/") { ex ->
            seen += ex.requestURI.path to ex.requestHeaders.getFirst("Idempotency-Key")
            zones += ex.requestHeaders.getFirst("X-Time-Zone")
            ex.requestBody.readBytes()
            val status = answers.removeFirstOrNull() ?: 201
            val bytes = (if (status < 300) completion else """{"error":"x","errorDescription":"nope"}""").toByteArray()
            ex.sendResponseHeaders(status, bytes.size.toLong())
            ex.responseBody.use { it.write(bytes) }
        }
        server.start()
    }

    @AfterTest
    fun stop() {
        server.stop(0)
        dir.toFile().deleteRecursively()
    }

    // An unreachable port stands in for a network that is down.
    private fun reporter(
        reachable: Boolean,
        keys: List<String> = listOf("k1", "k2", "k3"),
    ): QueuedCompletionReporter {
        val port = if (reachable) server.address.port else 1
        val client = CompletionClient({ "http://127.0.0.1:$port/api/v1" }, { "tok" }, { clientZone })
        val next = ArrayDeque(keys)
        return QueuedCompletionReporter(
            CompletionReporter(client, maxAttempts = 1),
            ReportQueue(dir.resolve("queue.json")),
            { next.removeFirst() },
            { captureZone },
            { events += it },
        )
    }

    private fun queue() = ReportQueue(dir.resolve("queue.json"))

    @Test
    fun `a report that fails offline is queued and survives a restart`() {
        assertIs<ReportOutcome.Offline>(reporter(false).report(7, passed))
        val restored = queue().all()
        assertEquals(listOf("k1"), restored.map { it.idempotencyKey })
        assertEquals(7, restored.single().lessonId)
        assertTrue(restored.single().result.passed)
    }

    @Test
    fun `queued reports are sent in order with their original keys and removed`() {
        reporter(false).report(7, passed)
        reporter(false, listOf("k2")).report(8, passed)
        val events = reporter(true).flush()
        assertEquals(listOf("k1", "k2"), seen.map { it.second })
        assertEquals(listOf("/api/v1/lessons/7/completions", "/api/v1/lessons/8/completions"), seen.map { it.first })
        assertEquals(2, events.count { it is FlushEvent.Sent })
        assertTrue(queue().isEmpty())
    }

    @Test
    fun `a flush while offline keeps the queue and does not duplicate it`() {
        reporter(false).report(7, passed)
        reporter(false).flush()
        reporter(false).flush()
        assertEquals(1, queue().all().size)
        assertEquals(0, seen.size)
    }

    @Test
    fun `a flushed report is not sent a second time`() {
        reporter(false).report(7, passed)
        reporter(true).flush()
        reporter(true).flush()
        assertEquals(1, seen.size)
    }

    @Test
    fun `a flush stops at the first report that fails offline to keep the order`() {
        val queue = queue()
        queue.add(PendingReport(7, "a", passed))
        queue.add(PendingReport(8, "b", passed))
        assertTrue(reporter(false).flush().isEmpty())
        assertEquals(listOf("a", "b"), queue.all().map { it.idempotencyKey })
    }

    @Test
    fun `a new report is queued behind older ones while the server is down and sent after them when it is back`() {
        reporter(false).report(7, passed)
        assertIs<ReportOutcome.Offline>(reporter(false, listOf("k2")).report(8, passed))
        assertEquals(listOf("k1", "k2"), queue().all().map { it.idempotencyKey })
        assertIs<ReportOutcome.Reported>(reporter(true, listOf("k3")).report(9, passed))
        assertEquals(listOf("k1", "k2", "k3"), seen.map { it.second })
        assertTrue(queue().isEmpty())
    }

    @Test
    fun `a 409 or 404 drops the report with an event`() {
        reporter(false).report(7, passed)
        reporter(false, listOf("k2")).report(8, passed)
        answers += 409
        answers += 404
        val dropped = reporter(true).flush()
        assertEquals(listOf(7, 8), dropped.filterIsInstance<FlushEvent.Dropped>().map { it.report.lessonId })
        assertTrue(queue().isEmpty())
    }

    @Test
    fun `the listener hears about each settled report`() {
        reporter(false).report(7, passed)
        val r = reporter(true)
        answers += 409
        r.flush()
        assertIs<FlushEvent.Dropped>(events.single())
    }

    @Test
    fun `a server error keeps the report queued`() {
        reporter(false).report(7, passed)
        answers += 500
        assertTrue(reporter(true).flush().isEmpty())
        assertEquals(1, queue().all().size)
    }

    @Test
    fun `a failed run is neither sent nor queued`() {
        assertNull(reporter(false).report(7, CheckResult(false, emptyList())))
        assertTrue(queue().isEmpty())
    }

    @Test
    fun `a queued report is replayed with the time zone of its completion`() {
        captureZone = "Pacific/Auckland"
        reporter(false).report(7, passed)
        assertEquals("Pacific/Auckland", queue().all().single().timeZone)
        clientZone = "America/New_York"
        captureZone = "America/New_York"
        reporter(true).flush()
        assertEquals(listOf<String?>("Pacific/Auckland"), zones)
    }

    @Test
    fun `a queue file without a time zone is still read and sent with the current zone`() {
        Files.writeString(
            dir.resolve("queue.json"),
            """[{"lessonId":7,"idempotencyKey":"old","result":{"passed":true,"tests":[]}}]""",
        )
        val restored = queue().all().single()
        assertNull(restored.timeZone)
        clientZone = "Asia/Tokyo"
        assertEquals(1, reporter(true).flush().count { it is FlushEvent.Sent })
        assertEquals(listOf<String?>("Asia/Tokyo"), zones)
    }

    @Test
    fun `a corrupt queue file reads as empty`() {
        Files.writeString(dir.resolve("queue.json"), "{not json")
        assertTrue(queue().isEmpty())
    }
}
