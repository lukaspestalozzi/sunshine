package sunshine.harness.side.local

import androidx.compose.ui.test.junit4.ComposeTestRule
import sunshine.harness.remote.AgentSeam
import sunshine.harness.remote.RemoteAppSide
import sunshine.harness.remote.Rpc
import sunshine.harness.remote.WorldServer
import sunshine.harness.side.AppSide

/**
 * The app's side of a run on the JVM (change emulator-driver, step 3a, O5): in the harness's own
 * process, or with the system property `sunshine.side=loopback` (`run.mjs … --side loopback`)
 * across the loopback of [Rpc], so that the JVM runs what the driver will read through Binder.
 */
object Sides {
    /** `local` (the default) or `loopback`. */
    val MODE: String = System.getProperty("sunshine.side")?.ifEmpty { null } ?: "local"

    /** `local` (the default) or `loopback`: the platform's clock, HTTP, hook and storage reach the world through the seam's calls (3a.4). */
    val SEAM: String = System.getProperty("sunshine.seam")?.ifEmpty { null } ?: "local"

    /**
     * `compose` (the default) or `view`: the roots read from the app's views and the touches sent
     * to them by [ViewTouch], as the agent has them (3a.5).
     */
    val TOUCH: String = System.getProperty("sunshine.touch")?.ifEmpty { null } ?: "compose"

    fun of(device: LocalDevice, compose: ComposeTestRule): AppSide {
        require(TOUCH == "compose" || TOUCH == "view") { "sunshine.touch is compose or view; found \"$TOUCH\"" }
        val local = LocalAppSide(device, compose, views = TOUCH == "view")
        require(SEAM == "local" || SEAM == "loopback") { "sunshine.seam is local or loopback; found \"$SEAM\"" }
        require(SEAM == "local" || MODE == "loopback") { "sunshine.seam=loopback needs sunshine.side=loopback" }
        return when (MODE) {
            "local" -> local

            // The user interface, time, the graph and the files through the agent's core (3a.2, 3a.3); with the seam (3a.4).
            "loopback" -> {
                val core = AgentCore(local) { local.seam }
                val connect: ((WorldServer) -> Unit)? =
                    if (SEAM ==
                        "loopback"
                    ) {
                        { world -> local.seam = AgentSeam(Rpc.loopback(world)) { block -> device.main.run(block) } }
                    } else {
                        null
                    }
                RemoteAppSide(Rpc.loopback(core), local, connect)
            }

            else -> throw IllegalArgumentException("sunshine.side is local or loopback; found \"$MODE\"")
        }
    }
}
