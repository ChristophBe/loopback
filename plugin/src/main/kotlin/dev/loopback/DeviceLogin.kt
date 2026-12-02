package dev.loopback

import dev.loopback.api.model.DeviceAuthorization

/** How a device-code sign-in ended. */
sealed interface LoginOutcome {
    data object SignedIn : LoginOutcome

    /** The device code ran out; the learner can start again. */
    data object Expired : LoginOutcome

    data object Denied : LoginOutcome

    data class Offline(
        val message: String,
    ) : LoginOutcome

    data class Failed(
        val message: String,
    ) : LoginOutcome

    data object Cancelled : LoginOutcome
}

/** Runs the device-code sign-in: start it, then poll until the learner approves the code. */
class DeviceLogin(
    private val auth: AuthClient,
    private val store: TokenStore,
    private val clock: () -> Long = System::currentTimeMillis,
    private val sleep: (Long) -> Unit = Thread::sleep,
) {
    fun start(): ContentResult<DeviceAuthorization> = auth.startDeviceAuthorization()

    /** Blocks, so call it off the UI thread. [cancelled] is checked before every poll. */
    fun await(
        authorization: DeviceAuthorization,
        cancelled: () -> Boolean = { false },
    ): LoginOutcome {
        val deadline = clock() + authorization.expiresIn * MILLIS_PER_SECOND
        var intervalMillis = maxOf(authorization.interval, 1) * MILLIS_PER_SECOND
        var outcome: LoginOutcome? = null
        while (outcome == null) {
            outcome =
                when {
                    cancelled() -> LoginOutcome.Cancelled
                    clock() >= deadline -> LoginOutcome.Expired
                    else -> {
                        sleep(intervalMillis)
                        val poll = if (cancelled()) null else auth.pollToken(authorization.deviceCode)
                        if (poll == TokenPoll.SlowDown) intervalMillis += SLOW_DOWN_STEP_MILLIS
                        if (poll == null) LoginOutcome.Cancelled else finish(poll, cancelled)
                    }
                }
        }
        return outcome
    }

    /** The outcome a poll ends the sign-in with, or null to poll again. */
    private fun finish(
        poll: TokenPoll,
        cancelled: () -> Boolean,
    ): LoginOutcome? =
        when (poll) {
            is TokenPoll.Granted ->
                if (cancelled()) {
                    LoginOutcome.Cancelled
                } else {
                    store.save(poll.tokens.toStored(clock()))
                    LoginOutcome.SignedIn
                }
            TokenPoll.Pending, TokenPoll.SlowDown -> null
            TokenPoll.Expired -> LoginOutcome.Expired
            TokenPoll.Denied -> LoginOutcome.Denied
            is TokenPoll.Offline -> LoginOutcome.Offline(poll.message)
            is TokenPoll.Failed -> LoginOutcome.Failed(poll.message)
        }

    private companion object {
        const val MILLIS_PER_SECOND = 1000L
        const val SLOW_DOWN_STEP_MILLIS = 5000L
    }
}
