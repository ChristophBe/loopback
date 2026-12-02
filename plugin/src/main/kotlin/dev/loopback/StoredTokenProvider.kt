package dev.loopback

import dev.loopback.api.model.TokenResponse

fun TokenResponse.toStored(nowMillis: Long): StoredTokens =
    StoredTokens(accessToken, refreshToken, nowMillis + expiresIn * MILLIS_PER_SECOND)

internal const val MILLIS_PER_SECOND = 1000L

/** Supplies the stored access token and refreshes it with POST /auth/refresh shortly before it expires. */
class StoredTokenProvider(
    private val store: TokenStore,
    private val auth: AuthClient,
    private val clock: () -> Long = System::currentTimeMillis,
) : TokenProvider {
    /**
     * Returns null when the learner is signed out, the refresh token was rejected (the tokens are then cleared)
     * or the server cannot be reached (the tokens are kept for the next call).
     */
    override fun token(): String? = synchronized(LOCK) { current() }

    private fun current(): String? {
        val stored = store.load()
        return when {
            stored == null -> null
            stored.expiresAtMillis - EXPIRY_MARGIN_MILLIS > clock() -> stored.accessToken
            else -> refresh(stored)
        }
    }

    private fun refresh(stored: StoredTokens): String? =
        when (val refreshed = auth.refresh(stored.refreshToken)) {
            is ContentResult.Success -> {
                store.save(refreshed.value.toStored(clock()))
                refreshed.value.accessToken
            }
            is ContentResult.Unauthorized -> {
                store.clear()
                null
            }
            is ContentResult.Failure -> null
        }

    private companion object {
        /** Shared by every provider, because the refresh token works once. */
        val LOCK = Any()
        const val EXPIRY_MARGIN_MILLIS = 30_000L
    }
}
