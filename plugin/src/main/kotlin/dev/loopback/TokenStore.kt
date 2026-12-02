package dev.loopback

import com.google.gson.Gson
import com.google.gson.JsonParseException
import com.intellij.credentialStore.CredentialAttributes
import com.intellij.credentialStore.Credentials
import com.intellij.credentialStore.generateServiceName
import com.intellij.ide.passwordSafe.PasswordSafe

/** The signed-in token pair. [expiresAtMillis] is the wall-clock time the access token stops working. */
data class StoredTokens(
    val accessToken: String,
    val refreshToken: String,
    val expiresAtMillis: Long,
)

/** Persists the token pair between IDE runs. */
interface TokenStore {
    fun load(): StoredTokens?

    fun save(tokens: StoredTokens)

    fun clear()
}

/** Keeps the tokens in the IDE's PasswordSafe, never in a settings file. */
class PasswordSafeTokenStore : TokenStore {
    private val gson = Gson()
    private val attributes = CredentialAttributes(generateServiceName("loopback", "tokens"))

    override fun load(): StoredTokens? {
        val json = PasswordSafe.instance.getPassword(attributes) ?: return null
        return try {
            gson.fromJson(json, StoredTokens::class.java)
        } catch (_: JsonParseException) {
            null
        }
    }

    override fun save(tokens: StoredTokens) {
        PasswordSafe.instance.set(attributes, Credentials("loopback", gson.toJson(tokens)))
    }

    override fun clear() {
        PasswordSafe.instance.set(attributes, null)
    }
}
