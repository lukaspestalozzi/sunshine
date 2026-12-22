package sunshine.emulator.device

import android.app.Instrumentation
import android.content.Context
import sunshine.harness.world.World

/**
 * The app and the test package as [EmuPositions] and [EmuDialog] reach them (change
 * emulator-driver, step 3b): the agent answers for the app, and the driver is the test package
 * (`DriverLocationApp`). Everything that location's steps read of the app goes through here.
 */
interface LocationApp {
    /** A context for the platform's services and its package manager, which name the app by [packageName]. */
    val context: Context

    /** The app's package. */
    val packageName: String

    /** The test package's instrumentation: the shell's identity, UI Automator. */
    val instrumentation: Instrumentation

    val shell: EmuShell

    /** The scenario's world while it runs: S and the hook's record of the positions that the app took. */
    val world: World?

    /** Whether the app's activity is in front. */
    val inFront: Boolean

    /** Whether the platform holds [permission] granted to the app. */
    fun granted(permission: String): Boolean

    /** Runs what the app's main thread has queued, up to now. */
    fun drain()

    /** Runs [block], a wait for the platform, and fails the step when [what] does not end. */
    fun <T> watch(what: String, block: () -> T): T

    /** The test providers, which the test package owns, never the app. */
    val feed: Feed

    /** The app's requests of permissions. */
    val asks: Asks

    /** Step 203: the device reports [degrees] from now on. */
    fun heading(degrees: Double)

    /**
     * Step 26 after the launch: [change] is made where the user makes it, in the system settings
     * (design L4). Where it withdraws [withdrawn], which the app holds, the platform ends the app's
     * process for it. The driver puts the app in the background first when it is in front, makes the change,
     * takes the end where there is one, and brings the app back to the front.
     */
    fun changeInSettings(withdrawn: List<String>, what: String, change: () -> Unit)

    /** The test package's test providers of positions. */
    interface Feed {
        fun add(name: String)

        fun remove(name: String)

        fun set(name: String, lat: Double, lon: Double, accuracyM: Float, timeMs: Long, elapsedNs: Long)
    }

    /** What the app asked the platform for, as the dialogs' steps read it. */
    interface Asks {
        /** Every set of permissions that the app asked the platform for, in order. */
        fun askedPermissions(): List<List<String>>

        /** The app's last request for location in this scenario, or null. */
        fun lastLocationAsk(): LocationAsk?

        /** True while a permission request of the app may still show a dialog. */
        fun requestOpen(): Boolean

        /** The user answered a dialog of the platform ([EmuDialog]). */
        fun answered()
    }

    /** A request for location: the permissions asked for, and the access before it ([EmuPositions.locationGrants]). */
    class LocationAsk(val names: List<String>, val before: List<EmuPositions.Grant>?)
}
