package sunshine.harness.device

import android.app.Notification
import android.app.NotificationChannel
import android.content.Intent
import android.graphics.Bitmap
import android.os.Handler
import android.os.Looper
import java.io.File
import java.time.ZoneId
import sunshine.harness.geo.Position
import sunshine.harness.run.AccessWord
import sunshine.harness.run.AnswerWord
import sunshine.harness.run.DeviceSetting
import sunshine.harness.run.Kept
import sunshine.harness.world.World

/**
 * What stands for the device in a scenario run (design D6.2): everything of design D5.2's table
 * that differs between the JVM run (Robolectric, `JvmDevice` in `:app`'s `src/test`) and the
 * emulator run (`EmuDevice` in `src/androidTest`), and nothing else. The runner, the world and the
 * step definitions are the same code in both runs and reach the device only through this
 * interface. It names no class of the JVM run (no Robolectric), so that the emulator implements
 * it as it is.
 *
 * Each part is a nested interface of its own, so that the packages of wave 3 implement disjoint
 * files. A member that has no form on the JVM throws [EmulatorOnly] there; the JVM run never
 * reaches one, because it leaves the `@emulator` scenarios out (STEPS.md 4.8), and the runner
 * fails a step that reaches one although STEPS.md 4.8 does not list it.
 *
 * Sizes are in px unless a name says pt; 1 pt is 1 dp (SPEC 0.2).
 */
interface Device {
    /** Which run this is. */
    val kind: Kind

    /** The app's process and its activity. */
    val process: AppProcess

    /** What the screen shows (pixels are only ever read from here: design D6.2). */
    val screen: Screen

    /** The window, the system's settings that change the app's configuration, the language. */
    val window: Window

    /** The device's network as the platform reports it (steps 5 to 7). */
    val radio: Radio

    /** The location switch, the positions, the location permission and its dialog. */
    val positions: Positions

    /** The job scheduler's view of the app's background work. */
    val jobs: Jobs

    /** What the platform shows of the app's notification and foreground job (emulator). */
    val notices: Notices

    /** The installed app as the platform holds it (emulator). */
    val installed: Installed

    /** What the app asked the platform to open outside it (links, system settings). */
    val opened: Opened

    /** The app's files as the platform holds them, and the storage's conditions. */
    val files: Files

    enum class Kind { JVM, EMULATOR }

    /**
     * A scenario begins in [world]: the device is in the state of STEPS.md 4.1 (the window, the
     * settings, the zone of [world]'s clock, the network online, location switched on, the app not
     * running). Called once, before the first step.
     */
    fun start(world: World)

    /** The scenario has ended: the app's activity and process end, and what [start] changed is undone. */
    fun finish()

    /**
     * The device part's own of a checkpoint (change emulator-driver, stage 5, L12): what a resumed
     * phase restores after the restart of the device. None by default.
     */
    fun carry(): Map<String, Any?> = emptyMap()

    /** A phase after a restart of the device begins in [world], with the device part's own [carried]: the app is not running. */
    fun resume(world: World, carried: Map<String, Any?>): Unit =
        throw UnsupportedOperationException("only the driver goes on after a restart of the device")

    /** The phase ended with a restart of the device: the app's process is left to the restart, and nothing else is undone. */
    fun endPhase(): Unit = throw UnsupportedOperationException("only the driver ends a phase with a restart of the device")

    /**
     * A finger of the harness comes down on the screen (a tap, a swipe, a drag, a held slider):
     * the platform leaves the navigation by keys and is in touch mode again, as after a real
     * touch. Nothing on the JVM, where a key of the harness never leaves touch mode. On the
     * emulator the touch mode is the display's and outlasts the scenario, and the harness's
     * touches go straight into the app's views, past the platform's input stages that would end
     * the navigation by keys (round 4 of the self-test, group C).
     */
    fun fingerDown() = Unit

    /**
     * What the platform holds for the app, as text, for a failed scenario's artifacts
     * (`platform.txt`): null on the JVM, whose models the harness's own code holds; on the
     * emulator the platform's own records that the steps read (its location requests).
     */
    fun evidence(): String? = null

    /**
     * A motion of the platform that runs on real time and that the app's window waits for, named,
     * or null (STEPS.md 5.2: a step waits for it). Null on the JVM, where none runs. On the
     * emulator the on-screen keyboard that the window asked for and that is not yet shown or
     * hidden, or whose motion runs (round 4, group B); bounded, so that a keyboard that never
     * comes (a hardware keyboard) does not hold the step. Also the compass's next reading on its
     * way to a listener that registered while a heading is reported (change `emulator-compass`).
     */
    fun platformMotion(): String? = null

    /**
     * The app's process and its one activity (design D6.2: `AppProcess`). Its members run the app's
     * code (the activity's lifecycle, the graph), so a step calls them inside `run.appCode { … }`:
     * whatever the app throws there ends it (STEPS.md 4.7), never the step's definition.
     */
    interface AppProcess {
        /** True while the app's process runs (its object graph exists). */
        val running: Boolean

        /** True while the activity is resumed, in front. */
        val inFront: Boolean

        /** The user starts the app from its icon (step 51): a launch, or a return to a kept task. */
        fun launch()

        /**
         * The timing steps' cold start (STEPS.md 6.16): the app's process starts without an
         * activity, where it does not run in the harness's own process (the driver, change
         * emulator-driver 4.8); in the harness's process the app's code is there already.
         */
        fun startWithoutActivity() {}

        /** The user removes the app from the recent apps (step 54): the next start is a launch. */
        fun close()

        /** The user leaves the app without closing it (step 55). */
        fun toBackground()

        /** The user comes back to the app (step 56). */
        fun toForeground()

        /** The platform ends the process (steps 58, 59); its saved instance state is kept when [keepState]. */
        fun endProcess(keepState: Boolean)

        /**
         * The platform ends the app's process in the background, as it ends a cached process (step
         * 59, after step 55); its saved instance state is kept. Where the device has no such end of
         * its own, it is [endProcess].
         */
        fun endInBackground() = endProcess(keepState = true)

        /**
         * The app's write reached an armed cut (steps 61, 219) on its writing thread: [end] ends the
         * process. In the app's own process it comes first on the main thread, before anything
         * queued there; from outside the app's process it comes before the write's thread runs on.
         */
        fun endAtCut(end: () -> Unit) {
            Handler(Looper.getMainLooper()).postAtFrontOfQueue(end)
        }

        /** The user force-stops the app (step 254): the process ends and the saved state is dropped. */
        fun forceStop()

        /** The device restarts (step 60): emulator only on Android (STEPS.md 4.8). */
        fun restartDevice()

        /** Step 219's cut asked for a restart of the device from a thread of the world; the step's end restarts it (L12). */
        val restartPending: Boolean get() = false

        /** The app is updated to a newer version while it is closed (step 209): the data are kept. */
        fun update()

        /**
         * Waits until the platform has ended the moves of the activity that a step started (the
         * back key's finish or move to the back, STEPS.md 5.2). Nothing on the JVM, where they end
         * at once; on the emulator they run on real time. [leaving]: the step sent a back that the
         * platform takes (the app has no back of its own there), so a move is first awaited to begin.
         */
        fun awaitMoves(leaving: Boolean = false) = Unit

        /**
         * Takes the processes of the app that the platform started and that wait before any code
         * of the app runs (change emulator-driver, stage 4, L2): only the step thread lets the app
         * run. True when one was taken. Nothing where the app runs in the harness's process.
         */
        fun takeArrivals(): Boolean = false

        /**
         * One round of the platform's scheduler where the driver is its clock (change
         * emulator-driver, stage 4, L6): starts or stops the app's owed work by the world's
         * conditions. What the platform has still to do for it (a started job not yet running),
         * which counts as work in progress for idle, or null. Nothing where the app runs in the
         * harness's process.
         */
        fun scheduleRound(): String? = null

        /** The screen turns off (step 57). */
        fun screenOff()

        /** The screen turns on (step 57). */
        fun screenOn()

        /** The app's log since the scenario began, for the artifacts of a failure (DX-5). */
        fun log(): List<String>
    }

    /** The screen (design D6.2: `Screen`). */
    interface Screen {
        /** What the screen shows now: every window of the app, dialogs included, at its place. */
        fun shot(): Bitmap

        /**
         * Step 239's shot (design D6.2), taken on the main thread right after a frame of the map:
         * the frame just drawn, before the main thread draws the next one, the size of the screen
         * in px. The JVM composes it as [shot] does; the emulator copies the app's window
         * (`PixelCopy`), since the platform's screenshot of the display waits for a still screen
         * and cannot be taken on the main thread (package 40, round 4).
         */
        fun frameShot(): Bitmap = shot()

        /** The screen's size in px. */
        val widthPx: Int
        val heightPx: Int

        /** px per pt. */
        val density: Float

        /** The system bars' insets of the app's window, in px. */
        val insets: InsetsPx
    }

    /** Insets in px. */
    data class InsetsPx(val top: Int, val bottom: Int, val left: Int, val right: Int)

    /** The window and the device's display settings (design D6.2: `Window`). */
    interface Window {
        /** The window's size in pt (step 44); before a launch, the size it starts with. */
        fun size(widthPt: Int, heightPt: Int)

        /** Rotation to landscape or portrait (step 45). */
        fun rotate(landscape: Boolean)

        /** Split screen with about [share] of the screen (step 252): emulator only. */
        fun split(share: Double)

        /** A free window of that size in dp (step 253): emulator only. */
        fun free(widthPt: Int, heightPt: Int)

        /** The platform's text size in percent (step 46). */
        fun textScale(percent: Double)

        /** Dark mode on or off (step 48). */
        fun dark(on: Boolean)

        /** The device's language with its region's formats, as a BCP 47 tag (step 49). */
        fun language(tag: String)

        /** A device setting of `{setting}` (step 48). */
        fun setting(setting: DeviceSetting, on: Boolean)

        /**
         * The device's time zone becomes [zone] (step 2): the platform's default zone and, while the
         * app runs, the platform's broadcast of the change. The world's clock holds the zone that
         * the app reads on its next return to the front.
         */
        fun zone(zone: ZoneId)
    }

    /** The device's network as the platform reports it (design D6.2: `Radio`; D9 gap 2). */
    interface Radio {
        fun online()

        fun offline()

        /** Connected, but the default network has no validated internet access (step 7). */
        fun noInternet()

        /** Online through mobile data (step 6) when on. */
        fun metered(on: Boolean)
    }

    /** Location (design D6.2: `Positions`; STEPS.md 4.4). */
    interface Positions {
        /** The device's location switch (step 25). */
        fun switch(on: Boolean)

        /** The device reports a position now (step 27), with its accuracy in metres. */
        fun give(position: Position, accuracyM: Double)

        /** The device's last known position, received that long before S (step 28). */
        fun lastKnown(position: Position, ageMs: Long)

        /** No position is reported (the default). */
        fun none()

        /** The device's compass heading from now on (step 203). */
        fun heading(degrees: Double)

        /** The app's location access (step 26 sets it after the launch). */
        var access: AccessWord

        /** The platform's location permission dialog. */
        val dialog: PermissionDialog
    }

    /** A permission dialog of the platform (location, notifications). */
    interface PermissionDialog {
        /** True while the dialog is open (step 31). */
        fun shown(): Boolean

        /** The dialog's text, where the platform shows one. */
        fun text(): String?

        /** The user answers the open dialog (steps 29, 30). */
        fun choose(answer: AnswerWord)

        /** The open dialog offers precise and approximate access (step 256). */
        fun offersBothPrecisions(): Boolean
    }

    /** The job scheduler (design D6.2: `Jobs`). */
    interface Jobs {
        /** Whether the constraints of the app's background work hold: a network, storage not low. */
        fun constraints(network: Boolean, storageNotLow: Boolean)

        /** From now on the platform refuses the app's data-sync foreground jobs (step 213): emulator only. */
        fun refuseForeground()

        /** The app's background work that runs now, by name. */
        fun running(): List<String>
    }

    /** What the platform shows of the app's notifications (design D6.2: `Notices`): emulator only. */
    interface Notices {
        /** The app's download notification, if one is shown. */
        fun progress(): Notification?

        /** The app's notification channel of that id. */
        fun channel(id: String): NotificationChannel?

        /** The app's running foreground service's type, or null when none runs. */
        fun foregroundJob(): String?

        /** The platform's dialog that asks to allow notifications. */
        val notifyDialog: PermissionDialog
    }

    /** The installed app (design D6.2: `Installed`): emulator only. */
    interface Installed {
        /** The installed app's application id, name and version. */
        fun identity(): Map<String, String>

        /** The permissions that the installed app requests, without the app's own. */
        fun permissions(): List<String>

        /** The installed app's `minSdkVersion`. */
        fun minSdk(): Int

        /** Whether a backup of the device, or a device transfer, holds what [kept] names. */
        fun backup(kept: Kept): Boolean
    }

    /** What the app asked the platform to open (design D6.2: `Opened`). */
    interface Opened {
        /** Every activity outside the app that the app started, in order. */
        fun all(): List<Intent>

        /** The last of them, or null. */
        fun last(): Intent? = all().lastOrNull()
    }

    /** The app's files and the storage's conditions (design D6.2: `Files`). */
    interface Files {
        /** Every file of the app's internal storage, its cache included. */
        fun appFiles(): List<File>

        /** The system or the user clears the app's cache (step 43). */
        fun clearCache()

        /** The storage becomes full: no tile can be written (step 38). */
        fun fill()

        /** The platform's low-storage condition holds or ends (step 38). */
        fun low(on: Boolean)
    }
}

/**
 * Thrown by a member of [Device] that has no form in this run (on the JVM: the platform's own
 * behaviour, which STEPS.md 4.8 runs on the emulator only).
 */
class EmulatorOnly(what: String) : UnsupportedOperationException("$what needs the emulator (STEPS.md 4.8): the JVM run has no form of it")

/** Thrown by a member of a part that a later package of the change writes. */
class NotYet(what: String, pkg: String) : UnsupportedOperationException("$what comes with package $pkg of the change android-app")
