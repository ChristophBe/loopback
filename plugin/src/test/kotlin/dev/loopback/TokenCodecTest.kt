package dev.loopback

import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNull

class TokenCodecTest {
    @Test
    fun `round trips a token pair`() {
        val tokens = StoredTokens("a", "r", 123L)
        assertEquals(tokens, TokenCodec.decode(TokenCodec.encode(tokens)))
    }

    @Test
    fun `missing, corrupt and incomplete values read as signed out`() {
        assertNull(TokenCodec.decode(null))
        assertNull(TokenCodec.decode(""))
        assertNull(TokenCodec.decode("{not json"))
        assertNull(TokenCodec.decode("""{"accessToken":"a"}"""))
    }
}
