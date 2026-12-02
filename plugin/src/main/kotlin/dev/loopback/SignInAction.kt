package dev.loopback

import com.intellij.openapi.actionSystem.AnAction
import com.intellij.openapi.actionSystem.AnActionEvent
import com.intellij.openapi.project.DumbAware

/** Tools > Sign in to loopback: opens the device-code sign-in dialog. */
class SignInAction :
    AnAction(),
    DumbAware {
    override fun actionPerformed(e: AnActionEvent) {
        val auth = AuthClient({ LoopbackSettings.getInstance().apiBaseUrl })
        SignInDialog(e.project, DeviceLogin(auth, PasswordSafeTokenStore())).show()
    }
}
