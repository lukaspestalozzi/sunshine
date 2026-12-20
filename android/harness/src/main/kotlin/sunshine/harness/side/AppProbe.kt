package sunshine.harness.side

import android.app.Notification
import android.app.NotificationChannel
import android.content.res.Configuration
import android.graphics.Rect
import java.util.Locale
import sunshine.app.state.Page
import sunshine.core.Camera
import sunshine.harness.app.SimulatedClock
import sunshine.harness.device.Device
import sunshine.harness.ui.Fonts
import sunshine.harness.ui.Timing
import sunshine.harness.world.Horizons

/**
 * What the harness reads of the app's object graph, its activity and its application, and the few
 * things it does to them (change emulator-driver, design-stages-2-3.md S2-D1). Each member is one
 * call whose answer is data, so that the remote side (stage 3) can send it. A member that runs the
 * app's code is called inside `run.appCode { … }` by its caller, as before the move.
 */
interface AppProbe {
    /** The map's camera now (STEPS.md 4.6 item 3); the app is running. */
    fun camera(): Camera

    /** The `Overlay opacity` stored now, in % (OVL-5); the app is running. */
    fun overlayOpacityPercent(): Int

    /** The page that the app's router shows, or null when the app has no graph; never builds one. */
    fun page(): Page?

    /**
     * A number for the app's graph as built now, or null when it has none; never builds one. It
     * changes only when the graph is replaced, so a new number is a new process (app/Frames).
     */
    fun graphId(): Long?

    /**
     * Calls [created] at each creation of an activity of the app, before it is created, with true
     * when the activity has no saved state (a launch) and the graph's [graphId] at that moment.
     * Ends when the returned function is called. Across processes [created] runs on a thread of the
     * driver while the app waits for it, so it must not call the app (R3.3).
     */
    fun watchCreations(created: (launch: Boolean, graph: Long?) -> Unit): () -> Unit

    /** Each line of the region list, from the top (step 260); null when `RegionsState` has no `statusLines()`. */
    fun regionStatusLines(): List<String>?

    /** The activity while it exists, or null. */
    fun activity(): ActivityState?

    /** True when the activity is in front and its window, or one of its shown views, keeps the screen on (CFG-2). */
    fun keepsScreenOn(): Boolean

    /** The locale of the activity's resources, or null when there is no activity. */
    fun locale(): Locale?

    /** True when the application's configuration is in landscape. */
    fun landscape(): Boolean

    /** True when the platform's accessibility is on with touch exploration (a screen reader). */
    fun touchExploration(): Boolean

    /** The app's package name. */
    fun packageName(): String

    /** The values of `<version>` and `<application id>` (STEPS.md 3.2, `RequestChecks.placeholders`). */
    fun placeholders(): Map<String, String>

    /** The font files that the app ships (`Fonts.bundled`). */
    fun fonts(): List<Fonts.Bundled>

    /** Writes what [horizons] states into the running app's graph. */
    fun applyHorizons(horizons: Horizons)

    /**
     * Makes every later launch's graph get what [horizons] states before its activity is created,
     * while the app's platform has the world's clock [s] (`Horizons.claimReach`: once per world).
     */
    fun reachHorizons(horizons: Horizons, s: SimulatedClock)

    /** The process starts anew without an activity: its graph is built again, with what [horizons] states (the timing steps). */
    fun rebuildGraph(horizons: Horizons)

    /** The process ends: the graph is dropped and none is built until the next start. */
    fun endProcess()

    /**
     * The starter of the app's works, or the self-test stub's stand-in for this run's platform
     * (the timing steps; LocalAppSide only until change 7). It starts and cancels a work on the
     * app's main thread. Fails the step when the app's platform is not built.
     */
    fun works(): Timing.Starter

    /** The platform's reduced motion as the app reads it (step 159). */
    fun reducedMotion(): Boolean

    /**
     * The system bars' and the display cutout's insets of the activity's window in px, as the
     * window reads them (`Device.Screen.insets`); all 0 without an activity or its window.
     */
    fun windowInsets(): Device.InsetsPx

    /** Whether the activity's window is in touch mode, as the app's views read it; null without the activity's window. */
    fun inTouchMode(): Boolean?

    /** The application's and the activity's window as the window's steps read them (`EmuWindow`, change emulator-driver 3b). */
    fun windowState(): WindowState

    /** Runs what the app's main thread has queued, up to now. */
    fun drainMain()

    /** Listens in the app's process for the platform's broadcast of the time zone [id]; null stops listening. */
    fun listenZone(id: String?)

    /** Waits at most [ms] for the broadcast that [listenZone] listens for; then the main thread has run what it posted. */
    fun zoneHeard(ms: Long): Boolean

    /** The app's shown notification with a progress bar, or null (`Device.Notices.progress`). */
    fun progressNotification(): Notification?

    /** The app's notification channel [id] as the platform holds it, or null (`Device.Notices.channel`). */
    fun notificationChannel(id: String): NotificationChannel?

    /** The types that the manifest declares for the app's service running in the foreground, "none", or null when none runs. */
    fun declaredForegroundTypes(): String?
}

/**
 * The app's configurations and its activity's window: copies, taken on the app's main thread.
 * [activity], [taskId] and [bounds] are null without an activity; [bounds] also before Android 11.
 */
data class WindowState(
    val app: Configuration,
    val activity: Configuration?,
    val visible: Boolean,
    val taskId: Int?,
    val multiWindow: Boolean,
    val bounds: Rect?
)

/** The activity as the steps read it. */
data class ActivityState(
    val finishing: Boolean,
    val isMain: Boolean,
    /**
     * The activity's lifecycle state as AndroidX names it (`RESUMED`, `STARTED`, `CREATED`, ...):
     * the driver reads the app's moves to the background and back from it (change emulator-driver,
     * stage 4, L4).
     */
    val state: String = ""
)
