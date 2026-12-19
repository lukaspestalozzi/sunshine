package sunshine.harness.side.local

import androidx.compose.ui.test.junit4.ComposeTestRule
import sunshine.harness.remote.RemoteUiSource
import sunshine.harness.remote.Rpc
import sunshine.harness.side.AppSide
import sunshine.harness.side.UiSource

/**
 * The app's side of a run on the JVM (change emulator-driver, step 3a, O5): in the harness's own
 * process, or with the system property `sunshine.side=loopback` (`run.mjs … --side loopback`)
 * across the loopback of [Rpc], so that the JVM runs what the driver will read through Binder.
 */
object Sides {
    /** `local` (the default) or `loopback`. */
    val MODE: String = System.getProperty("sunshine.side")?.ifEmpty { null } ?: "local"

    fun of(device: LocalDevice, compose: ComposeTestRule): AppSide {
        val local = LocalAppSide(device, compose)
        return when (MODE) {
            "local" -> local
            "loopback" -> Loopback(local)
            else -> throw IllegalArgumentException("sunshine.side is local or loopback; found \"$MODE\"")
        }
    }

    /** [local] with its user interface read through the agent's core and [RemoteUiSource] (3a.2). */
    class Loopback(local: AppSide) : AppSide by local {
        override val ui: UiSource = RemoteUiSource(Rpc.loopback(AgentCore(local.ui)))
    }
}
