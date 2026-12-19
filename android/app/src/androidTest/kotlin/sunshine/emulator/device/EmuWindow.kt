package sunshine.emulator.device

import android.Manifest
import android.accessibilityservice.AccessibilityServiceInfo
import android.app.AlarmManager
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.res.Configuration
import android.content.res.Resources
import android.graphics.Point
import android.hardware.display.DisplayManager
import android.os.Build
import android.os.LocaleList
import android.provider.Settings
import android.view.Display
import android.view.accessibility.AccessibilityManager
import android.view.accessibility.AccessibilityWindowInfo
import androidx.test.uiautomator.UiDevice
import java.math.BigDecimal
import java.time.ZoneId
import java.util.Locale
import java.util.TimeZone
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit
import kotlin.math.abs
import kotlin.math.ceil
import kotlin.math.roundToInt
import sunshine.app.ui.MainActivity
import sunshine.harness.device.Device
import sunshine.harness.run.DeviceSetting
import sunshine.harness.run.StepFailed
import sunshine.harness.steps.DisplayDensity

/**
 * The window and the display settings on the emulator (design D5.2, D6.2; STEPS.md 4.1, 4.8), set
 * on the platform itself by its shell commands and read back from it:
 *
 * - **The window's size** (step 44): `wm size` in px at the display's density, at the rotation 0
 *   (as on the JVM a size resets the rotation); **the rotation** (step 45): the platform's fixed
 *   user rotation (`settings put system accelerometer_rotation 0`, `user_rotation` 0 or 1), which
 *   swaps width and height and turns the system bars, held by the window manager itself
 *   ([userRotation]); **the density** (step 210, before the
 *   launch): `wm density`, with the size in px set again so that the size in dp stays (SPEC 0.2).
 * - **The text size** (step 46): `settings put system font_scale`; **dark mode**: `cmd uimode
 *   night yes|no`; **reduce motion**: the three animation scales of `Settings.Global` at 0 (1 when
 *   off), which the platform also hands to the app's animators; **the screen reader**: touch
 *   exploration, requested by the instrumentation's own accessibility connection (`UiAutomation`,
 *   which is an enabled accessibility service), so that the app's `AccessibilityManager` reports
 *   it enabled with touch exploration on, as with TalkBack; the harness's taps go to the app's
 *   views directly and are not explored; **the 12-hour clock**: `settings put system time_12_24`
 *   (the platform's `ACTION_TIME_CHANGED` is a protected broadcast that the shell cannot send; the
 *   app reads the setting when it formats).
 * - **The language** (step 49): the platform's own locale list, set as the system's settings set
 *   it (`LocalePicker.updateLocales` with the shell's permission to change the configuration),
 *   else, on Android 13 and newer, as the app's own language (`cmd locale set-app-locales`).
 * - **The time zone** (step 2): the platform's zone (`AlarmManager.setTimeZone` with the shell's
 *   permission, else `cmd alarm set-timezone`), whose change the platform broadcasts to the app;
 *   the step waits until the broadcast has reached the process.
 * - **Split screen** (step 252) and **free windows** (step 253): the platform's own window
 *   management (below), which the emulator's image may not offer: then the step fails and says so.
 *
 * A change reaches the app as the platform delivers it (VIEW-4): to an activity in front at once,
 * to one in the background when it returns. A step waits until the platform reports the change in
 * the display or the application's configuration, and while the activity is visible until the
 * activity has it too. Everything is set back at the scenario's end ([finish]), since
 * `emulator-run.mjs` resets only the window, the density, the font scale, the rotation, dark mode
 * and the location switch before the next scenario.
 */
class EmuWindow(private val device: EmuDevice) :
    Device.Window,
    DisplayDensity {
    private val app: Context get() = device.process.app
    private val shell: EmuShell get() = device.shell

    /** The window's size in dp at the rotation 0, and the display's density, as the scenario began or a step set them. */
    private var widthDp = 0
    private var heightDp = 0
    private var dpi = 0
    private var rotated = false

    /** A rotation made while the app was in the background, to landscape when true: checked at its return. */
    @Volatile private var pendingRotation: Boolean? = null

    private var before: Before? = null

    /** The window's size in dp and the density as the scenario began (change `emulator-real-ends`). */
    private var startSize: Triple<Int, Int, Int>? = null

    /** A step set the text size or dark mode, which the scenario's end sets back (change `emulator-real-ends`). */
    private var textOrDark = false

    /**
     * Why a real end of the app's process cannot carry the window (change `emulator-real-ends`), or
     * null: the next phase's start takes the window as it finds it for the scenario's own, so a
     * change that a step made would not be set back at the scenario's end.
     */
    fun carryProblem(): String? {
        val b = before ?: return null
        val changed = listOfNotNull(
            "the language".takeIf { b.localeChanged || b.appLocaleChanged },
            "the time zone".takeIf { b.zoneChanged },
            "the animation scales".takeIf { b.scalesChanged },
            "the clock".takeIf { b.twelveChanged },
            "the screen reader".takeIf { b.reader },
            "the free windows".takeIf { b.freeform != null },
            "the rotation".takeIf { rotated || pendingRotation != null },
            "the window's size or density".takeIf { startSize != Triple(widthDp, heightDp, dpi) },
            "the text size or dark mode".takeIf { textOrDark }
        )
        return if (changed.isEmpty()) null else "a change of ${changed.joinToString(", ")}"
    }

    /** What [finish] sets back. */
    private class Before(
        val sizeOverride: String?,
        val densityOverride: Int?,
        val locales: LocaleList,
        val zone: String,
        val autoZone: String?,
        val scales: Map<String, String?>,
        val twelve: String?,
        var localeChanged: Boolean = false,
        var appLocaleChanged: Boolean = false,
        var zoneChanged: Boolean = false,
        var scalesChanged: Boolean = false,
        var twelveChanged: Boolean = false,
        var reader: Boolean = false,
        var freeform: Map<String, String?>? = null
    )

    /** The scenario begins: the window's state as the platform has it (emulator-run.mjs set its size from the profile or the tag). */
    fun start() {
        pendingRotation = null
        val size = shell.run("wm", "size").out
        val density = shell.run("wm", "density").out
        val physical = parseSize(size, "Physical size") ?: throw IllegalStateException("`wm size` gave no physical size: $size")
        val override = parseSize(size, "Override size")
        val physicalDpi = parseInt(density, "Physical density") ?: throw IllegalStateException("`wm density` gave no density: $density")
        val overrideDpi = parseInt(density, "Override density")
        dpi = overrideDpi ?: physicalDpi
        val (w, h) = override ?: physical
        widthDp = (w * BASE_DPI / dpi).roundToInt()
        heightDp = (h * BASE_DPI / dpi).roundToInt()
        rotated = false
        startSize = Triple(widthDp, heightDp, dpi)
        textOrDark = false
        // The rotation 0, in the window manager itself: emulator-run.mjs put the settings back, and
        // round 9 began a scenario in landscape all the same (group R).
        userRotation(0, "the scenario's start")
        before = Before(
            sizeOverride = override?.let { "${it.first}x${it.second}" },
            densityOverride = overrideDpi,
            locales = Resources.getSystem().configuration.locales,
            zone = TimeZone.getDefault().id.let { shell.run("getprop", "persist.sys.timezone").out.trim().ifEmpty { it } },
            autoZone = Settings.Global.getString(app.contentResolver, Settings.Global.AUTO_TIME_ZONE),
            scales = ANIMATION_SCALES.associateWith { Settings.Global.getString(app.contentResolver, it) },
            twelve = Settings.System.getString(app.contentResolver, Settings.System.TIME_12_24)
        )
    }

    /** The scenario has ended: what the steps changed is set back. */
    fun finish() {
        val b = before ?: return
        before = null
        val problems = ArrayList<String>()

        fun undo(what: String, block: () -> Unit) {
            try {
                block()
            } catch (e: Throwable) {
                problems.add("$what: $e")
            }
        }
        undo("the screen reader") { if (b.reader) screenReader(false) }
        undo("the animation scales") {
            if (b.scalesChanged) for ((name, value) in b.scales) shell.run("settings", "put", "global", name, value ?: "1")
        }
        undo("the clock") { if (b.twelveChanged) shell.run("settings", "put", "system", "time_12_24", b.twelve ?: "24") }
        undo("the language") {
            if (b.localeChanged) setSystemLocales(b.locales)
            if (b.appLocaleChanged) shell.run("cmd", "locale", "set-app-locales", app.packageName, "--locales", "")
        }
        undo("the time zone") {
            if (b.zoneChanged) {
                setZone(b.zone)
                b.autoZone?.let { shell.run("settings", "put", "global", Settings.Global.AUTO_TIME_ZONE, it) }
            }
        }
        undo("the free windows") {
            b.freeform?.forEach { (name, value) ->
                if (value == null) shell.run("settings", "delete", "global", name) else shell.run("settings", "put", "global", name, value)
            }
        }
        undo("the display") {
            userRotation(0, "the scenario's end")
            if (b.densityOverride != null) shell.run("wm", "density", "${b.densityOverride}") else shell.run("wm", "density", "reset")
            if (b.sizeOverride != null) shell.run("wm", "size", b.sizeOverride) else shell.run("wm", "size", "reset")
            shell.run("settings", "put", "system", "font_scale", "1.0")
            shell.run("cmd", "uimode", "night", "no")
        }
        if (problems.isNotEmpty()) android.util.Log.w(TAG, "the window's state was not set back: ${problems.joinToString("; ")}")
    }

    override fun size(widthPt: Int, heightPt: Int) {
        require(widthPt > 0 && heightPt > 0) { "a window of $widthPt × $heightPt pt has no area" }
        widthDp = widthPt
        heightDp = heightPt
        rotated = false
        userRotation(0, "the window of $widthPt × $heightPt pt")
        applySize()
        awaitDisplay("the window of $widthPt × $heightPt pt")
    }

    override fun rotate(landscape: Boolean) {
        rotated = !rotated
        userRotation(if (rotated) 1 else 0, "the rotation to ${if (landscape) "landscape" else "portrait"}")
        if (!device.process.visible) {
            // The app not in front (not launched, or in the background): the launcher in front
            // keeps the display in portrait, and the platform turns it when the app comes to the
            // front (round 4, group H): checked then.
            pendingRotation = landscape
            return
        }
        awaitRotation(landscape)
    }

    /**
     * The app's activity is in front again: a rotation made while it was in the background has
     * reached it, and the display keeps it. Round 10 (self-test, step 45): the app took the rotation
     * with its return (the fixed rotation of the open transition), and about 0.5 s later, once the
     * transition had ended, the display turned back to portrait, with the window manager's user
     * rotation and the settings at 0 again although nothing of the harness had written them. So
     * the rotation is watched for [RETURN_HOLD_MS]; where the display or the window manager lets
     * it go, what the window manager holds is logged and the rotation is set again, through the
     * other one, and awaited.
     */
    fun returned() {
        val landscape = pendingRotation
        if (landscape == null) {
            keptRotation()
            return
        }
        pendingRotation = null
        awaitRotation(landscape)
        val rotation = if (rotated) 1 else 0
        val wanted = "lock $rotation"
        val orientation = if (landscape) Configuration.ORIENTATION_LANDSCAPE else Configuration.ORIENTATION_PORTRAIT
        val until = System.nanoTime() + RETURN_HOLD_MS * 1_000_000
        var lost: String? = null
        while (lost == null && System.nanoTime() - until < 0) {
            val held = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) heldRotation() else null
            val shown = device.main.run { app.resources.configuration.orientation }
            if ((held != null && held != wanted) || shown != orientation || !settingsHold(rotation)) {
                lost = "the window manager holds `$held`, the settings ${if (settingsHold(rotation)) "hold" else "do not hold"} " +
                    "the rotation $rotation, the app's orientation is ${if (shown == orientation) "kept" else "lost"}"
            } else {
                Thread.sleep(POLL_MS)
            }
        }
        if (lost == null) return
        val to = if (landscape) "landscape" else "portrait"
        android.util.Log.w(TAG, "after the return the rotation to $to was let go: $lost; ${rotationState()}")
        shell.run("wm", "user-rotation", "lock", "${(rotation + 1) % 2}")
        userRotation(rotation, "the rotation again after the return")
        awaitRotation(landscape)
    }

    /**
     * The app's activity is in front and no rotation waits for it: the display shows the scenario's
     * rotation. Round 11 (step 92, group R again): a scenario that had set the rotation 0 at its
     * start, with the window manager holding `lock 0` and the settings at 0, launched the app, and
     * the window manager turned the display with the launch (`userRotation=1` in its log): the
     * scenario before it had ended in landscape. Where the display shows the other rotation, what
     * the window manager holds is logged and the rotation is set again, now that the app is in
     * front, through the other one, and awaited; the launch fails if the display does not take it.
     */
    private fun keptRotation() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.R) return
        val w = ceil(widthDp * dpi / BASE_DPI).toInt()
        val h = ceil(heightDp * dpi / BASE_DPI).toInt()
        if (w == h) return
        val (ew, eh) = if (rotated) h to w else w to h
        val (dw, dh, _) = display()
        if (dw != eh || dh != ew) return
        val rotation = if (rotated) 1 else 0
        android.util.Log.w(
            TAG,
            "at the app's launch the display is $dw × $dh px, the other rotation than the scenario's $rotation: the window manager " +
                "holds `${heldRotation()}`, the settings ${if (settingsHold(rotation)) "hold" else "do not hold"} it; ${rotationState()}"
        )
        shell.run("wm", "user-rotation", "lock", "${(rotation + 1) % 2}")
        userRotation(rotation, "the rotation again after the launch")
        awaitDisplay("the scenario's rotation $rotation after the launch")
    }

    /**
     * The scenario ends, before the app's process does (EmuDevice.finish): a rotation of the
     * scenario is set back to 0 while the app may still be in front. Round 11: the scenario after
     * one that ended in landscape began in landscape although the end and the start had both set
     * the rotation 0 with the launcher in front. The launcher asks for no sensor
     * (`lastOrientation=5`), and the platform appears to keep the user rotation that held when it
     * came to the front and to put it back when an app comes to the front, over what was set
     * meanwhile (likely AOSP's rotation reversion of `NOSENSOR` activities; not confirmed). So the
     * rotation 0 is set before the launcher comes to the front. It never fails: what it cannot do
     * is logged, and the scenario's start and the launch check the rotation again.
     */
    fun leaving() {
        if (before == null) return
        try {
            val wasRotated = rotated
            rotated = false
            userRotation(0, "the scenario's end, before the app's")
            if (wasRotated && device.process.visible) awaitDisplay("the rotation 0 at the scenario's end")
        } catch (e: Throwable) {
            android.util.Log.w(TAG, "the rotation was not set back before the app's end: $e")
        }
    }

    /** The display's rotation as the window manager reports it (`dumpsys window displays`), for the log. */
    private fun rotationState(): String = shell
        .run("dumpsys", "window", "displays")
        .out
        .lineSequence()
        .map { it.trim() }
        .filter { line -> ROTATION_WORDS.any { line.contains(it) } }
        .take(STATE_LINES)
        .joinToString(" | ")

    private fun awaitRotation(landscape: Boolean) {
        awaitDisplay("the rotation to ${if (landscape) "landscape" else "portrait"}")
        awaitConfiguration("the rotation") {
            it.orientation ==
                if (landscape) Configuration.ORIENTATION_LANDSCAPE else Configuration.ORIENTATION_PORTRAIT
        }
    }

    /** Step 210: the display's density, before the launch; the size in dp stays (SPEC 0.2). */
    override fun density(dpi: Int) {
        require(dpi > 0) { "a density of $dpi dpi" }
        this.dpi = dpi
        shell.run("wm", "density", "$dpi")
        applySize()
        awaitDisplay("the density of $dpi dpi")
    }

    override fun textScale(percent: Double) {
        require(percent > 0) { "a text size of $percent %" }
        val scale = BigDecimal.valueOf(percent).divide(BigDecimal(100)).stripTrailingZeros().toPlainString()
        shell.run("settings", "put", "system", "font_scale", scale)
        textOrDark = true
        awaitConfiguration("the text size of $percent %") { abs(it.fontScale - percent / 100.0) < 0.001 }
    }

    override fun dark(on: Boolean) {
        shell.run("cmd", "uimode", "night", if (on) "yes" else "no")
        textOrDark = true
        awaitConfiguration("dark mode ${if (on) "on" else "off"}") {
            (it.uiMode and Configuration.UI_MODE_NIGHT_MASK == Configuration.UI_MODE_NIGHT_YES) == on
        }
    }

    override fun language(tag: String) {
        val locale = Locale.forLanguageTag(tag)
        require(locale.language.isNotEmpty()) { "no language $tag" }
        val b = before ?: throw IllegalStateException("the scenario has not begun")
        val wanted = LocaleList(locale)
        val way =
            try {
                setSystemLocales(wanted)
                b.localeChanged = true
                null
            } catch (e: Throwable) {
                e
            }
        if (way != null) {
            if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) {
                throw StepFailed("the device's language could not be set to $tag: $way")
            }
            shell.run("cmd", "locale", "set-app-locales", app.packageName, "--locales", tag)
            b.appLocaleChanged = true
        }
        awaitConfiguration("the language $tag") { it.locales[0]?.toLanguageTag() == locale.toLanguageTag() }
    }

    override fun setting(setting: DeviceSetting, on: Boolean) {
        when (setting) {
            DeviceSetting.DARK_MODE -> dark(on)
            DeviceSetting.REDUCE_MOTION -> reduceMotion(on)
            DeviceSetting.SCREEN_READER -> screenReader(on)
            DeviceSetting.TWELVE_HOUR -> twelveHour(on)
        }
    }

    override fun zone(zone: ZoneId) {
        val b = before ?: throw IllegalStateException("the scenario has not begun")
        if (!b.zoneChanged) {
            b.zoneChanged = true
            shell.run("settings", "put", "global", Settings.Global.AUTO_TIME_ZONE, "0")
        }
        TimeZone.setDefault(TimeZone.getTimeZone(zone))
        setZone(zone.id)
    }

    // --- 252, 253: split screen and free windows -------------------------------------------------

    /**
     * Step 252: the app shares the screen with the system's Settings in the platform's split screen
     * (Android 12L and newer: the window manager shell's `moveToSideStage`), at the side that
     * holds the bottom in portrait and the right in landscape; then the divider is dragged so that
     * the app has about [share] of the screen, and the platform snaps it to its nearest target.
     * From Android 13 the shell takes its commands under their controller's name
     * (`WMShell splitscreen moveToSideStage`); a command it does not know is answered with the
     * shell's whole state (round 6), and then the other form is tried.
     * When the app is already in split screen (a scenario's second share), only the divider is
     * dragged: the shell refuses to move a task that is already in split screen, and on API 37 its
     * process ended on that refusal and took both stages with it (round 8, group T3).
     */
    override fun split(share: Double) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S_V2) {
            throw StepFailed(
                "split screen by the platform's window manager shell needs Android 12L and newer; this device runs API ${Build.VERSION.SDK_INT}"
            )
        }
        if (inSplit()) {
            dragDivider(share)
            return
        }
        val process = device.process
        val activity = process.activity ?: throw StepFailed("the app has no activity to show in split screen: launch it first")
        val task = activity.taskId
        // The other app: the system's Settings, in front, then the app again on top of it.
        shell.run("am", "start", "-W", "-a", Settings.ACTION_SETTINGS)
        process.toForeground()
        val forms =
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                listOf(listOf("splitscreen", "moveToSideStage"), listOf("moveToSideStage"))
            } else {
                listOf(listOf("moveToSideStage"), listOf("splitscreen", "moveToSideStage"))
            }
        val answers = ArrayList<String>()
        for (form in forms) {
            val command = (form + listOf("$task", "1")).joinToString(" ")
            val out = shell.run("dumpsys", "activity", "service", "SystemUIService", "WMShell", *form.toTypedArray(), "$task", "1")
            device.watch("the split screen") {
                val until = System.nanoTime() + SETTLE_MS * 1_000_000
                while (!inSplit() && System.nanoTime() - until < 0) Thread.sleep(POLL_MS)
            }
            if (inSplit()) break
            val text = out.toString().trim()
            answers +=
                if (text.contains("BackAnimationController")) {
                    "`WMShell $command` answered with the shell's whole state (a command it does not know)"
                } else {
                    "`WMShell $command` answered `${text.lineSequence().take(SPLIT_ANSWER_LINES).joinToString(" ")}`"
                }
        }
        if (!inSplit()) {
            throw StepFailed("the platform did not show the app in split screen (${answers.joinToString("; ")})")
        }
        dragDivider(share)
    }

    /**
     * Step 253: a free window of that size in dp (the platform's freeform windowing mode, which the
     * image must support: `enable_freeform_support` and resizable activities are switched on for
     * the scenario), started with the launcher's intent in that mode and resized by `am task resize`.
     */
    override fun free(widthPt: Int, heightPt: Int) {
        val b = before ?: throw IllegalStateException("the scenario has not begun")
        if (b.freeform == null) {
            val names = listOf("enable_freeform_support", "force_resizable_activities")
            b.freeform = names.associateWith { Settings.Global.getString(app.contentResolver, it) }
            for (name in names) shell.run("settings", "put", "global", name, "1")
        }
        val process = device.process
        val activity = process.activity ?: throw StepFailed("the app has no activity to show in a free window: launch it first")
        val task = activity.taskId
        // The app's own activity as the manifest names it (in the self-test the runner makes it a stub), with the
        // launcher's intent and single top: the platform moves the app's task into the free window and keeps its
        // activity; another intent made a new activity on top of the old one, which the platform stopped later
        // (round 6: its `onStop` after the scenario's end).
        val component = "${app.packageName}/${MainActivity::class.java.name}"
        val started = shell.run(
            "am",
            "start",
            "--windowingMode",
            "$WINDOWING_MODE_FREEFORM",
            "-a",
            "android.intent.action.MAIN",
            "-c",
            "android.intent.category.LAUNCHER",
            "-f",
            "$FREE_START_FLAGS",
            "-n",
            component
        )
        val w = ceil(widthPt * dpi / BASE_DPI).toInt()
        val h = ceil(heightPt * dpi / BASE_DPI).toInt()
        val left = 0
        val top = statusBarPx()
        val resized = shell.run("am", "task", "resize", "$task", "$left", "$top", "${left + w}", "${top + h}")
        awaitConfiguration("the free window of $widthPt × $heightPt pt", soft = true) {
            abs(it.screenWidthDp - widthPt) <= 1 && abs(it.screenHeightDp - heightPt) <= 1
        }
        val c = device.main.run { process.activity?.resources?.configuration }
        if (c == null || abs(c.screenWidthDp - widthPt) > 1 || abs(c.screenHeightDp - heightPt) > 1) {
            throw StepFailed(
                "the platform did not give the app a free window of $widthPt × $heightPt pt: its window is " +
                    "${c?.screenWidthDp} × ${c?.screenHeightDp} dp " +
                    "(`am start --windowingMode 5` answered `${started.toString().trim()}`, " +
                    "`am task resize` answered `${resized.toString().trim()}`; the image needs freeform windows)"
            )
        }
    }

    /** The device this part belongs to. */
    val owner: EmuDevice get() = device

    // --- helpers ---------------------------------------------------------------------------------

    /**
     * The platform's fixed user rotation [rotation] (0, or 1 for landscape) for [what], as the
     * window manager itself holds it (round 9, group R). The settings alone (`accelerometer_rotation`
     * 0, `user_rotation`) left the window manager's own user rotation behind: a scenario began in
     * landscape although the settings had been put back to 0 twice before it (the window manager
     * logged `userRotation=1` at the launch, and step 128 read the wide layout), and a rotation made
     * while the launcher was in front never reached the app (self-test, step 45). So from Android 11
     * the window manager's state is read back by `wm user-rotation` (`lock N`, or `free`); where it
     * differs [ROTATION_SETTLE_MS] after the settings, it is set by `wm user-rotation lock` through
     * the other rotation, up to [ROTATION_TRIES] times, since a write of the value that the settings
     * already hold reaches no observer. Where the window manager holds the rotation and the
     * settings agree, nothing is written. Before Android 11, or where the answer cannot be read, the
     * settings are written as before. What remains different is logged; the steps that read the
     * display say what differs.
     */
    private fun userRotation(rotation: Int, what: String) {
        val wanted = "lock $rotation"
        val modern = Build.VERSION.SDK_INT >= Build.VERSION_CODES.R
        val first = if (modern) heldRotation() else null
        val agreed = settingsHold(rotation)
        if (first == wanted && agreed) return
        shell.run("settings", "put", "system", "accelerometer_rotation", "0")
        shell.run("settings", "put", "system", "user_rotation", "$rotation")
        if (first == null) {
            if (modern) android.util.Log.w(TAG, "$what: `wm user-rotation` gave no state: `${shell.run("wm", "user-rotation")}`")
            return
        }
        var held = awaitHeld(wanted)
        var tries = 0
        while (held != wanted && tries < ROTATION_TRIES) {
            tries++
            shell.run("wm", "user-rotation", "lock", "${(rotation + 1) % 2}")
            shell.run("wm", "user-rotation", "lock", "$rotation")
            held = awaitHeld(wanted)
        }
        // Worth a line of the log: the window manager differed from settings that held the rotation already, or did not take them.
        if ((agreed && first != wanted) || tries > 0 || held != wanted) {
            android.util.Log.w(
                TAG,
                "$what: the window manager held `$first` with the settings ${if (agreed) "already" else "not"} at the rotation " +
                    "$rotation, wanted `$wanted`; after $tries tries through the other rotation it holds `$held`"
            )
        }
    }

    /** The window manager's own user rotation (`wm user-rotation`: `lock N` or `free`), or null where the answer is not one. */
    private fun heldRotation(): String? = shell.run("wm", "user-rotation").out.trim().takeIf { ROTATION_ANSWER.matches(it) }

    /** Polls [heldRotation] until it is [wanted], for at most [ROTATION_SETTLE_MS]; returns the last answer. */
    private fun awaitHeld(wanted: String): String? {
        var held = heldRotation()
        val until = System.nanoTime() + ROTATION_SETTLE_MS * 1_000_000
        while (held != wanted && System.nanoTime() - until < 0) {
            Thread.sleep(POLL_MS)
            held = heldRotation()
        }
        return held
    }

    /** Whether the settings hold the fixed user rotation [rotation]. */
    private fun settingsHold(rotation: Int): Boolean =
        Settings.System.getInt(app.contentResolver, Settings.System.ACCELEROMETER_ROTATION, -1) == 0 &&
            Settings.System.getInt(app.contentResolver, Settings.System.USER_ROTATION, -1) == rotation

    private fun applySize() {
        val w = ceil(widthDp * dpi / BASE_DPI).toInt()
        val h = ceil(heightDp * dpi / BASE_DPI).toInt()
        shell.run("wm", "size", "${w}x$h")
    }

    /** The display's size in px and its density, as the platform reports them now. */
    @Suppress("DEPRECATION")
    private fun display(): Triple<Int, Int, Int> {
        val d = app.getSystemService(DisplayManager::class.java).getDisplay(Display.DEFAULT_DISPLAY)
        val p = Point().also { d.getRealSize(it) }
        val m = android.util.DisplayMetrics().also { d.getRealMetrics(it) }
        return Triple(p.x, p.y, m.densityDpi)
    }

    /** Waits until the display has the size and density of the state; fails when it does not within the limit. */
    private fun awaitDisplay(what: String) {
        val w = ceil(widthDp * dpi / BASE_DPI).toInt()
        val h = ceil(heightDp * dpi / BASE_DPI).toInt()
        val (ew, eh) = if (rotated) h to w else w to h
        var last = display()
        device.watch(what) {
            val until = System.nanoTime() + SETTLE_MS * 1_000_000
            while (System.nanoTime() - until < 0) {
                last = display()
                if (last.first == ew && last.second == eh && last.third == dpi) break
                Thread.sleep(POLL_MS)
            }
        }
        if (last.first != ew || last.second != eh || last.third != dpi) {
            throw StepFailed(
                "the platform did not take $what: the display is ${last.first} × ${last.second} px at ${last.third} dpi, " +
                    "expected $ew × $eh px at $dpi dpi"
            )
        }
        awaitConfiguration(what, soft = true) { it.densityDpi == dpi && (it.screenWidthDp > it.screenHeightDp) == (ew > eh) }
    }

    /**
     * Waits until the application's configuration, and while the app's activity is visible the
     * activity's, satisfy [holds]; then the main thread has handled what the change posted. With
     * [soft] it gives up quietly after the limit (the step that reads it says what differs).
     */
    private fun awaitConfiguration(what: String, soft: Boolean = false, holds: (Configuration) -> Boolean) {
        var ok = false
        device.watch(what) {
            val until = System.nanoTime() + SETTLE_MS * 1_000_000
            while (System.nanoTime() - until < 0) {
                ok = device.main.run {
                    val process = device.process
                    val activity = process.activity
                    holds(app.resources.configuration) && (activity == null || !process.visible || holds(activity.resources.configuration))
                }
                if (ok) break
                Thread.sleep(POLL_MS)
            }
            device.main.drain()
        }
        if (!ok && !soft) {
            val c = device.main.run { (device.process.activity?.resources ?: app.resources).configuration }
            throw StepFailed("the platform did not take $what within ${SETTLE_MS / 1000} s of real time: the app's configuration is $c")
        }
    }

    private fun reduceMotion(on: Boolean) {
        before?.scalesChanged = true
        val value = if (on) "0" else "1"
        for (name in ANIMATION_SCALES) shell.run("settings", "put", "global", name, value)
        device.watch("the animation scales") {
            while (ANIMATION_SCALES.any { Settings.Global.getFloat(app.contentResolver, it, 1f) != value.toFloat() }) Thread.sleep(POLL_MS)
        }
    }

    private fun screenReader(on: Boolean) {
        val automation = device.instrumentation.uiAutomation
        val info = automation.serviceInfo ?: throw StepFailed("the instrumentation's accessibility connection gives no service info")
        info.flags =
            if (on) {
                info.flags or AccessibilityServiceInfo.FLAG_REQUEST_TOUCH_EXPLORATION_MODE
            } else {
                info.flags and AccessibilityServiceInfo.FLAG_REQUEST_TOUCH_EXPLORATION_MODE.inv()
            }
        automation.serviceInfo = info
        before?.reader = on
        val manager = app.getSystemService(AccessibilityManager::class.java)
        var reported = false
        device.watch("the screen reader") {
            val until = System.nanoTime() + SETTLE_MS * 1_000_000
            while (System.nanoTime() - until < 0) {
                reported = manager.isEnabled && manager.isTouchExplorationEnabled
                if (reported == on) break
                Thread.sleep(POLL_MS)
            }
        }
        if (reported != on) {
            throw StepFailed(
                "the platform did not switch the screen reader ${if (on) "on" else "off"}: the accessibility manager reports " +
                    "enabled=${manager.isEnabled}, touch exploration=${manager.isTouchExplorationEnabled}"
            )
        }
    }

    private fun twelveHour(on: Boolean) {
        before?.twelveChanged = true
        val value = if (on) "12" else "24"
        shell.run("settings", "put", "system", "time_12_24", value)
        device.watch("the clock's setting") {
            while (Settings.System.getString(app.contentResolver, Settings.System.TIME_12_24) != value) Thread.sleep(POLL_MS)
        }
    }

    /** The platform's locale list, as the system's settings set it (hidden `LocalePicker.updateLocales`, with the shell's permission). */
    private fun setSystemLocales(locales: LocaleList) {
        val automation = device.instrumentation.uiAutomation
        automation.adoptShellPermissionIdentity(Manifest.permission.CHANGE_CONFIGURATION)
        try {
            val picker = Class.forName("com.android.internal.app.LocalePicker")
            picker.getMethod("updateLocales", LocaleList::class.java).invoke(null, locales)
        } catch (e: java.lang.reflect.InvocationTargetException) {
            throw e.cause ?: e
        } finally {
            automation.dropShellPermissionIdentity()
        }
    }

    /** The platform's time zone, with the shell's permission; waits until its broadcast has reached the process. */
    private fun setZone(id: String) {
        val current = shell.run("getprop", "persist.sys.timezone").out.trim()
        if (current == id) return
        val heard = CountDownLatch(1)
        val receiver =
            object : BroadcastReceiver() {
                override fun onReceive(context: Context, intent: Intent) {
                    if (intent.getStringExtra(EXTRA_TIME_ZONE) == id) heard.countDown()
                }
            }
        app.registerReceiver(receiver, IntentFilter(Intent.ACTION_TIMEZONE_CHANGED), Context.RECEIVER_NOT_EXPORTED)
        try {
            val automation = device.instrumentation.uiAutomation
            val direct =
                try {
                    automation.adoptShellPermissionIdentity(Manifest.permission.SET_TIME_ZONE)
                    app.getSystemService(AlarmManager::class.java).setTimeZone(id)
                    null
                } catch (e: Throwable) {
                    e
                } finally {
                    automation.dropShellPermissionIdentity()
                }
            if (direct != null) {
                val out = shell.run("cmd", "alarm", "set-timezone", id)
                if (shell.run("getprop", "persist.sys.timezone").out.trim() != id) {
                    throw StepFailed(
                        "the device's time zone could not be set to $id: $direct; `cmd alarm set-timezone` answered `${out.toString().trim()}`"
                    )
                }
            }
            if (!heard.await(SETTLE_MS, TimeUnit.MILLISECONDS)) {
                throw StepFailed("the platform did not broadcast the time zone $id to the app within ${SETTLE_MS / 1000} s of real time")
            }
            // The app's receivers, registered before this one, have had theirs; the main thread runs what they posted.
            device.main.run { Unit }
            device.main.drain()
        } finally {
            app.unregisterReceiver(receiver)
        }
    }

    /**
     * Whether the app is in split screen: the divider's window, where the platform has one, or the
     * app's activity in multi-window mode. On API 37 the shell draws the divider without a window
     * of its own (round 7: the shell entered split screen 1.3 s after the command, with the app's
     * task in the side stage at the bottom, and no divider window was listed).
     */
    private fun inSplit(): Boolean = dividerWindow() != null ||
        device.main.run { device.process.activity?.isInMultiWindowMode == true }

    private fun dividerWindow(): AccessibilityWindowInfo? =
        device.instrumentation.uiAutomation.windows.firstOrNull { it.type == AccessibilityWindowInfo.TYPE_SPLIT_SCREEN_DIVIDER }

    /** Drags the split screen's divider so that the app (at the bottom or the right) has about [share] of the screen. */
    private fun dragDivider(share: Double) {
        val (sw, sh, _) = display()
        val landscape = sw > sh
        // The divider's centre: its window's, else just before the app's side stage (bottom or right),
        // within the divider's own half width.
        val (cx, cy) =
            dividerWindow()?.let { divider ->
                val bounds = android.graphics.Rect().also { divider.getBoundsInScreen(it) }
                bounds.centerX() to bounds.centerY()
            } ?: run {
                val app = device.main.run { device.process.activity?.windowManager?.currentWindowMetrics?.bounds }
                    ?: throw StepFailed("the split screen shows no divider to drag, and the app has no window to find it by")
                val half = ceil(DIVIDER_HALF_DP * dpi / BASE_DPI).toInt()
                if (landscape) (app.left - half) to app.centerY() else app.centerX() to (app.top - half)
            }
        val ui = UiDevice.getInstance(device.instrumentation)
        if (landscape) {
            val x = (sw * (1 - share)).roundToInt()
            ui.drag(cx, cy, x, cy, DRAG_STEPS)
        } else {
            val y = (sh * (1 - share)).roundToInt()
            ui.drag(cx, cy, cx, y, DRAG_STEPS)
        }
        awaitConfiguration("the split screen's divider", soft = true) { true }
        Thread.sleep(SNAP_MS)
        device.main.drain()
        // The platform snaps the divider to its own targets (the size that it gives the app): the
        // app's part of the screen is about the share, else the drag missed.
        val window = device.main.run { device.process.activity?.windowManager?.currentWindowMetrics?.bounds }
            ?: throw StepFailed("the app has no window in split screen after the divider's drag")
        val part = if (landscape) window.width().toDouble() / sw else window.height().toDouble() / sh
        if (abs(part - share) > SPLIT_SLACK) {
            throw StepFailed(
                "the platform gave the app ${"%.2f".format(part)} of the screen in split screen (window $window on a display of " +
                    "${sw}x$sh px), expected about ${"%.2f".format(share)}"
            )
        }
    }

    private fun statusBarPx(): Int = ceil(STATUS_BAR_DP * dpi / BASE_DPI).toInt()

    private fun parseSize(text: String, label: String): Pair<Int, Int>? {
        val m = Regex("$label: (\\d+)x(\\d+)").find(text) ?: return null
        return m.groupValues[1].toInt() to m.groupValues[2].toInt()
    }

    private fun parseInt(text: String, label: String): Int? = Regex("$label: (\\d+)").find(text)?.groupValues?.get(1)?.toInt()

    companion object {
        private const val TAG = "EmuWindow"
        private const val BASE_DPI = 160.0
        private const val STATUS_BAR_DP = 24
        private const val SETTLE_MS = 10_000L

        /** How long the window manager may take to take the settings of the user rotation (its observer runs on its own thread). */
        private const val ROTATION_SETTLE_MS = 1_500L

        /** How often the user rotation is set through the other rotation where the window manager does not take it. */
        private const val ROTATION_TRIES = 3

        /** An answer of `wm user-rotation`. */
        private val ROTATION_ANSWER = Regex("free|lock [0-3]")

        /** How long the rotation is watched after the app's return (round 10: let go about 0.5 s after it). */
        private const val RETURN_HOLD_MS = 2_000L

        /** The words of the lines of `dumpsys window displays` that say how the display is rotated, and how many are logged. */
        private val ROTATION_WORDS = listOf("otation", "rientation", "everse")
        private const val STATE_LINES = 30

        /** `FLAG_ACTIVITY_NEW_TASK | FLAG_ACTIVITY_SINGLE_TOP | FLAG_ACTIVITY_RESET_TASK_IF_NEEDED`, as hex for `am start -f`. */
        private const val FREE_START_FLAGS = "0x30200000"

        /** How many lines of the shell's answer a failed split screen names. */
        private const val SPLIT_ANSWER_LINES = 3
        private const val POLL_MS = 20L
        private const val SNAP_MS = 1_000L

        /** Half the visible width of the split screen's divider (AOSP: 10 dp between the stages). */
        private const val DIVIDER_HALF_DP = 5
        private const val DRAG_STEPS = 40

        /** How far the app's part of the screen in split screen may lie from the share (the divider's width, the snap). */
        private const val SPLIT_SLACK = 0.12
        private const val EXTRA_TIME_ZONE = "time-zone"

        /** `WindowConfiguration.WINDOWING_MODE_FREEFORM`. */
        private const val WINDOWING_MODE_FREEFORM = 5

        private val ANIMATION_SCALES = listOf(
            Settings.Global.ANIMATOR_DURATION_SCALE,
            Settings.Global.TRANSITION_ANIMATION_SCALE,
            Settings.Global.WINDOW_ANIMATION_SCALE
        )
    }
}
