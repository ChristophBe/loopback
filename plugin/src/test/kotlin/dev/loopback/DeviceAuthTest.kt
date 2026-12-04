package dev.loopback

import com.sun.net.httpserver.HttpServer
import dev.loopback.api.model.DeviceAuthorization
import java.net.InetSocketAddress
import java.net.URI
import kotlin.test.AfterTest
import kotlin.test.BeforeTest
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertIs
import kotlin.test.assertNull

private class MemoryStore(
    var tokens: StoredTokens? = null,
) : TokenStore {
    override fun load() = tokens

    override fun save(tokens: StoredTokens) {
        this.tokens = tokens
    }

    override fun clear() {
        tokens = null
    }
}

class DeviceAuthTest {
    private lateinit var server: HttpServer
    private val requests = mutableListOf<Triple<String, String, String>>()
    private val responses = ArrayDeque<Pair<Int, String>>()
    private var now = 1_000_000L
    private val store = MemoryStore()

    private val tokensJson = """{"accessToken":"a1","refreshToken":"r1","expiresIn":900}"""
    private val authorization =
        DeviceAuthorization("dev", "ABCD-1234", URI("http://x/device"), interval = 1, expiresIn = 600)

    @BeforeTest
    fun start() {
        server = HttpServer.create(InetSocketAddress("127.0.0.1", 0), 0)
        server.createContext("/") { ex ->
            requests += Triple(ex.requestMethod, ex.requestURI.path, ex.requestBody.readBytes().decodeToString())
            val (status, body) = responses.removeFirstOrNull() ?: (500 to "{}")
            val bytes = body.toByteArray()
            ex.responseHeaders.add("Content-Type", "application/json")
            ex.sendResponseHeaders(status, bytes.size.toLong())
            ex.responseBody.use { it.write(bytes) }
        }
        server.start()
    }

    @AfterTest
    fun stop() = server.stop(0)

    private fun auth(base: String = "http://127.0.0.1:${server.address.port}/api/v1") = AuthClient({ base })

    private fun login(sleeps: MutableList<Long> = mutableListOf()) =
        DeviceLogin(auth(), store, clock = { now }, sleep = {
            sleeps += it
            now += it
        })

    private fun reply(
        status: Int,
        body: String,
    ) = responses.add(status to body)

    private fun error(code: String) = """{"error":"$code"}"""

    @Test
    fun `starts the device authorization with POST`() {
        reply(
            200,
            """{"deviceCode":"d","userCode":"U-1","verificationUri":"http://x/device","interval":5,"expiresIn":600}""",
        )
        val result = assertIs<ContentResult.Success<DeviceAuthorization>>(login().start())
        assertEquals("U-1", result.value.userCode)
        assertEquals(URI("http://x/device"), result.value.verificationUri)
        assertEquals("POST" to "/api/v1/auth/device", requests.single().let { it.first to it.second })
    }

    @Test
    fun `polls through pending and stores the tokens on success`() {
        reply(400, error("authorization_pending"))
        reply(400, error("authorization_pending"))
        reply(200, tokensJson)
        val sleeps = mutableListOf<Long>()
        assertEquals(LoginOutcome.SignedIn, login(sleeps).await(authorization))
        assertEquals(listOf(1000L, 1000L, 1000L), sleeps)
        assertEquals("/api/v1/auth/token", requests.last().second)
        assertEquals("""{"deviceCode":"dev"}""", requests.last().third)
        assertEquals(StoredTokens("a1", "r1", now + 900_000), store.tokens)
    }

    @Test
    fun `slow down lengthens the polling interval`() {
        reply(400, error("slow_down"))
        reply(200, tokensJson)
        val sleeps = mutableListOf<Long>()
        assertEquals(LoginOutcome.SignedIn, login(sleeps).await(authorization))
        assertEquals(listOf(1000L, 6000L), sleeps)
    }

    @Test
    fun `expired token ends the sign-in and stores nothing`() {
        reply(400, error("expired_token"))
        assertEquals(LoginOutcome.Expired, login().await(authorization))
        assertNull(store.tokens)
    }

    @Test
    fun `stops with expired when the device code runs out before approval`() {
        repeat(3) { reply(400, error("authorization_pending")) }
        val short = authorization.copy(expiresIn = 3)
        assertEquals(LoginOutcome.Expired, login().await(short))
        assertEquals(3, requests.size)
    }

    @Test
    fun `denied and unexpected errors are reported`() {
        reply(400, error("access_denied"))
        assertEquals(LoginOutcome.Denied, login().await(authorization))
        reply(500, "oops")
        assertIs<LoginOutcome.Failed>(login().await(authorization))
    }

    @Test
    fun `offline during polling is reported so the learner can retry`() {
        val offline = DeviceLogin(auth("http://127.0.0.1:1/api/v1"), store, clock = { now }, sleep = { now += it })
        assertIs<LoginOutcome.Offline>(offline.await(authorization))
        assertIs<ContentResult.Offline>(offline.start())
    }

    @Test
    fun `cancelling stops before the next poll`() {
        assertEquals(LoginOutcome.Cancelled, login().await(authorization) { true })
        assertEquals(0, requests.size)
    }

    @Test
    fun `provider returns null when signed out and the valid token otherwise`() {
        val provider = StoredTokenProvider(store, auth(), clock = { now })
        assertNull(provider.token())
        store.tokens = StoredTokens("a", "r", now + 600_000)
        assertEquals("a", provider.token())
        assertEquals(0, requests.size)
    }

    @Test
    fun `provider refreshes an expired token and stores the new pair`() {
        store.tokens = StoredTokens("old", "r0", now + 10_000)
        reply(200, tokensJson)
        val provider = StoredTokenProvider(store, auth(), clock = { now })
        assertEquals("a1", provider.token())
        assertEquals("/api/v1/auth/refresh", requests.single().second)
        assertEquals("""{"refreshToken":"r0"}""", requests.single().third)
        assertEquals(StoredTokens("a1", "r1", now + 900_000), store.tokens)
    }

    @Test
    fun `provider clears the tokens when the refresh token is rejected`() {
        store.tokens = StoredTokens("old", "r0", now - 1)
        reply(401, error("invalid_grant"))
        assertNull(StoredTokenProvider(store, auth(), clock = { now }).token())
        assertNull(store.tokens)
    }

    @Test
    fun `logout posts the refresh token and succeeds on 204`() {
        reply(204, "")
        assertEquals(ContentResult.Success(Unit), auth().logout("r0"))
        assertEquals("/api/v1/auth/logout", requests.single().second)
        assertEquals("""{"refreshToken":"r0"}""", requests.single().third)
    }

    @Test
    fun `logout reports a rejected request and an unreachable server`() {
        reply(400, error("invalid_request"))
        assertIs<ContentResult.ServerError>(auth().logout("r0"))
        assertIs<ContentResult.Offline>(auth("http://127.0.0.1:1/api/v1").logout("r0"))
    }

    @Test
    fun `provider keeps the tokens when offline or on a server error`() {
        val expired = StoredTokens("old", "r0", now - 1)
        store.tokens = expired
        assertNull(StoredTokenProvider(store, auth("http://127.0.0.1:1/api/v1"), clock = { now }).token())
        reply(500, "{}")
        assertNull(StoredTokenProvider(store, auth(), clock = { now }).token())
        assertEquals(expired, store.tokens)
    }

    @Test
    fun `provider keeps the tokens on a 400 that is not invalid_grant`() {
        val expired = StoredTokens("old", "r0", now - 1)
        store.tokens = expired
        reply(400, error("invalid_request"))
        assertNull(StoredTokenProvider(store, auth(), clock = { now }).token())
        assertEquals(expired, store.tokens)
    }

    @Test
    fun `a token response without tokens is a failure and stores nothing`() {
        reply(200, """{"expiresIn":900}""")
        assertIs<LoginOutcome.Failed>(login().await(authorization))
        assertNull(store.tokens)
    }

    @Test
    fun `cancelling while a poll is in flight discards the tokens`() {
        reply(200, tokensJson)
        var polls = 0
        assertEquals(LoginOutcome.Cancelled, login().await(authorization) { polls++ >= 2 })
        assertNull(store.tokens)
    }
}
