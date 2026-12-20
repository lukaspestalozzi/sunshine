package sunshine.emulator.device

import android.content.Context
import android.content.res.Configuration
import android.graphics.Rect

/**
 * The app's process as [EmuWindow] reads it (change emulator-driver, step 3b): in the in-process
 * run the app is the harness's own process (`EmuWindowApp`); from the driver the agent answers
 * for it (`DriverWindowApp`). Everything that [EmuWindow] reads of the app goes through here, so
 * the window's steps are the same code in both runners.
 */
interface WindowApp {
    /** A context for the platform's settings and services (the display, the alarm manager). */
    val context: Context

    /** The app's package. */
    val packageName: String

    /** Whether the app's activity is visible (in front, not stopped). */
    val visible: Boolean

    /** The application's configuration and, while the app has an activity, the activity's, read on the app's main thread. */
    fun configurations(): Configurations

    /** The task of the app's activity; null without an activity. */
    fun taskId(): Int?

    /** Whether the app's activity is in multi-window mode. */
    fun inMultiWindow(): Boolean

    /** The bounds of the activity's window in px; null without an activity. */
    fun windowBounds(): Rect?

    /** Whether the app's accessibility manager is enabled, and with touch exploration. */
    fun screenReader(): Pair<Boolean, Boolean>

    /** Runs what the app's main thread has queued, up to now. */
    fun drain()

    /** Brings the app's activity to the front. */
    fun toForeground()

    /** Runs [block], a wait for the platform, and fails the step when the app ends meanwhile or [what] does not end. */
    fun <T> watch(what: String, block: () -> T): T

    /**
     * Listens for the platform's broadcast of the time zone [id] in the app's process, from now;
     * the result waits for it.
     */
    fun hearZone(id: String): ZoneHeard

    /** The configurations of the application and of its activity (null without one). */
    data class Configurations(val app: Configuration, val activity: Configuration?)

    /** A listener for the time zone's broadcast in the app's process. */
    interface ZoneHeard {
        /** Waits at most [ms] for the broadcast; then the app's main thread has run what it posted. */
        fun await(ms: Long): Boolean

        fun close()
    }
}
