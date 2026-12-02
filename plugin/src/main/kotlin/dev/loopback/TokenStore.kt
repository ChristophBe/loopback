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

/** The JSON form in which the token pair is kept in the credential store. */
object TokenCodec {
    private val gson = Gson()

    fun encode(tokens: StoredTokens): String = gson.toJson(tokens)

    /** Null for a missing, corrupt or incomplete value, which reads as signed out. */
    fun decode(json: String?): StoredTokens? =
        try {
            gson.fromJson(json, StoredTokens::class.java)?.takeIf { it.accessToken != null && it.refreshToken != null }
        } catch (_: JsonParseException) {
            null
        }
}

/** Keeps the tokens in the IDE's PasswordSafe, never in a settings file. */
class PasswordSafeTokenStore : TokenStore {
    private val attributes = CredentialAttributes(generateServiceName("loopback", "tokens"))

    override fun load(): StoredTokens? = TokenCodec.decode(PasswordSafe.instance.getPassword(attributes))

    override fun save(tokens: StoredTokens) {
        PasswordSafe.instance.set(attributes, Credentials("loopback", TokenCodec.encode(tokens)))
    }

    override fun clear() {
        PasswordSafe.instance.set(attributes, null)
    }
}
