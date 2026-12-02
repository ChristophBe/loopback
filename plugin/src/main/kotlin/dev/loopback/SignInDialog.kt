package dev.loopback

import com.intellij.ide.BrowserUtil
import com.intellij.openapi.application.ApplicationManager
import com.intellij.openapi.application.ModalityState
import com.intellij.openapi.project.Project
import com.intellij.openapi.ui.DialogWrapper
import com.intellij.util.ui.JBUI
import dev.loopback.api.model.DeviceAuthorization
import java.awt.BorderLayout
import java.awt.Font
import java.util.concurrent.atomic.AtomicBoolean
import javax.swing.JButton
import javax.swing.JComponent
import javax.swing.JLabel
import javax.swing.JPanel

/** Shows the user code and the verification link, polls until the learner approves, and offers a retry. */
class SignInDialog(
    project: Project?,
    private val login: DeviceLogin,
) : DialogWrapper(project) {
    private val code = JLabel(" ").apply { font = font.deriveFont(Font.BOLD, CODE_FONT_SIZE) }
    private val status = JLabel("Starting sign-in...")
    private val open = JButton("Open verification page").apply { isVisible = false }
    private val retry = JButton("Try again").apply { isVisible = false }
    private var cancelled = AtomicBoolean(false)

    init {
        title = "Sign in to loopback"
        setOKButtonText("Close")
        isOKActionEnabled = true
        init()
        retry.addActionListener { begin() }
        begin()
    }

    override fun createCenterPanel(): JComponent =
        JPanel(BorderLayout(0, JBUI.scale(GAP))).apply {
            border = JBUI.Borders.empty(GAP)
            add(status, BorderLayout.NORTH)
            add(code, BorderLayout.CENTER)
            add(JPanel().also { it.add(open) }.also { it.add(retry) }, BorderLayout.SOUTH)
        }

    override fun createActions() = arrayOf(okAction)

    override fun dispose() {
        cancelled.set(true)
        super.dispose()
    }

    private fun begin() {
        cancelled.set(true)
        val mine = AtomicBoolean(false).also { cancelled = it }
        show("Starting sign-in...", "", retryVisible = false)
        open.isVisible = false
        ApplicationManager.getApplication().executeOnPooledThread {
            try {
                run(mine)
            } catch (
                @Suppress("TooGenericExceptionCaught") e: RuntimeException,
            ) {
                ui(mine) { showOutcome(LoginOutcome.Failed(e.message ?: "unexpected error")) }
            }
        }
    }

    private fun run(mine: AtomicBoolean) {
        when (val started = login.start()) {
            is ContentResult.Failure -> ui(mine) { show(failureText(started), "", retryVisible = true) }
            is ContentResult.Success -> {
                ui(mine) { showCode(started.value) }
                val outcome = login.await(started.value) { mine.get() }
                ui(mine) { showOutcome(outcome) }
            }
        }
    }

    private fun ui(
        token: AtomicBoolean,
        block: () -> Unit,
    ) = ApplicationManager.getApplication().invokeLater({
        if (!token.get()) block()
    }, ModalityState.any())

    private fun showCode(authorization: DeviceAuthorization) {
        show("Open ${authorization.verificationUri} and enter this code:", authorization.userCode, retryVisible = false)
        open.isVisible = true
        open.actionListeners.forEach { open.removeActionListener(it) }
        open.addActionListener { BrowserUtil.browse(authorization.verificationUri) }
    }

    private fun showOutcome(outcome: LoginOutcome) {
        when (outcome) {
            LoginOutcome.SignedIn -> show("Signed in.", "", retryVisible = false)
            LoginOutcome.Expired -> show("The code expired.", "", retryVisible = true)
            LoginOutcome.Denied -> show("Sign-in was denied.", "", retryVisible = true)
            is LoginOutcome.Offline -> show("Offline: ${outcome.message}", "", retryVisible = true)
            is LoginOutcome.Failed -> show("Sign-in failed: ${outcome.message}", "", retryVisible = true)
            LoginOutcome.Cancelled -> Unit
        }
        if (outcome != LoginOutcome.Cancelled) open.isVisible = false
    }

    private fun failureText(failure: ContentResult.Failure) =
        if (failure is ContentResult.Offline) "Offline: ${failure.message}" else "Sign-in failed: ${failure.message}"

    private fun show(
        text: String,
        userCode: String,
        retryVisible: Boolean,
    ) {
        status.text = text
        code.text = userCode.ifEmpty { " " }
        retry.isVisible = retryVisible
    }

    private companion object {
        const val GAP = 8
        const val CODE_FONT_SIZE = 24f
    }
}
