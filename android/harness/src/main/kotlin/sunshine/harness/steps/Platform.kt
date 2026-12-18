package sunshine.harness.steps

import android.app.Notification
import android.app.NotificationManager
import android.os.Build
import android.os.Handler
import android.os.Looper
import kotlin.math.abs
import sunshine.harness.geo.TileKeyH
import sunshine.harness.run.AnswerWord
import sunshine.harness.run.Identity
import sunshine.harness.run.Kept
import sunshine.harness.run.Registry
import sunshine.harness.run.StepContext
import sunshine.harness.world.StoredFormats

/**
 * The steps that need the emulator (package 32, STEPS.md 4.8): the notification dialog (30), the
 * download's notification and its foreground job (181, 182, 244, 245), the installed app (183,
 * 184, 263) and the device's backup (259), the device and its system image (211, 212), a refused
 * foreground job (213), split screen and free windows (252, 253), the restart (60) and the loss of
 * power (219). Each is registered emulator only: the JVM run never runs one, and the emulator's
 * device (`app/src/androidTest/kotlin/sunshine/emulator/device/`) reads and drives the platform
 * itself. Checks read the state at idle and never wait.
 *
 * Where `Device` has no member for what a step reads, the emulator's part implements an interface of
 * this file too, as `DisplayDensity` does for step 210: [BackupFiles] (step 259, `EmuInstalled`) and
 * [SystemPackages] (step 212, `EmuInstalled`).
 */
fun platformSteps(r: Registry) = PlatformSteps.register(r)

/**
 * What the device's backup would take of the files that hold some data (step 259), by the installed
 * app's backup rules as the platform parsed them: the emulator's `EmuInstalled`.
 */
interface BackupFiles {
    /** The files that hold [kept] now, and those of them that a cloud backup and a device transfer would take. */
    fun backupFiles(kept: Kept): Taken

    /** Paths relative to the app's data folder. */
    data class Taken(val files: List<String>, val cloud: List<String>, val transfer: List<String>)
}

/**
 * The packages of the device's system image, as the shell sees them (step 212): the app's own view
 * is limited by package visibility from Android 11 on, so that the app cannot tell an installed
 * package that it does not query from a missing one.
 */
interface SystemPackages {
    /** Whether the package [name] is installed on the device. */
    fun installed(name: String): Boolean
}

private object PlatformSteps {
    /** The lowest major version of Android that the app runs on (ANDROID-1). */
    private const val ANDROID_10 = 10

    /** Google Play services' package. */
    private const val PLAY_SERVICES = "com.google.android.gms"

    /** The API level of each major version of Android from 10 on (ANDROID-1). */
    private val API_LEVELS = mapOf(10 to 29, 11 to 30, 12 to 31, 13 to 33, 14 to 34, 15 to 35, 16 to 36, 17 to 37)

    /** A share of the progress text, such as `40 %` or `40%`. */
    private val PERCENT = Regex("""^\s*(\d+(?:[.,]\d+)?)\s*%\s*$""")

    fun register(r: Registry) {
        // 30 `the user allows/refuses notifications in the permission dialog` (Android 13 and later).
        r.step(30, emulatorOnly = true) {
            val allows = alt(0) == "allows"
            val dialog = device.notices.notifyDialog
            if (!dialog.shown()) {
                fail(
                    "the notification permission dialog is not shown, so the user cannot answer it" +
                        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) {
                            " (the device runs Android ${Build.VERSION.RELEASE}: the dialog exists from Android 13 on)"
                        } else {
                            ""
                        }
                )
            }
            run.appCode { dialog.choose(if (allows) AnswerWord.ALLOWS_PRECISE else AnswerWord.REFUSES) }
        }

        // 181 `a progress notification shows the title {text} and the progress {text}( in the channel {text})`.
        r.step(181, emulatorOnly = true) { progressShows(this) }

        // 182 `no progress notification is shown`.
        r.step(182, emulatorOnly = true) {
            val shown = device.notices.progress()
            if (shown != null) fail("a progress notification is shown (${describe(shown)}), expected none")
        }

        // 244 `the progress notification is ongoing and silent`.
        r.step(244, emulatorOnly = true) { ongoingAndSilent(this) }

        // 245 `the app runs a foreground job of the data-sync kind`.
        r.step(245, emulatorOnly = true) {
            val types = device.notices.foregroundJob()
            if (types == null) fail("the app runs no foreground job, expected one of the data-sync kind (`dataSync`)")
            if ("dataSync" !in types.split('|')) fail("the app's foreground job is of the kind `$types`, expected `dataSync`")
        }

        // 183 `the installed app's {identity} is {text}`.
        r.step(183, emulatorOnly = true) {
            val identity = param<Identity>(0)
            val expected = param<String>(1)
            if (identity == Identity.BUNDLE_ID) {
                fail("the bundle identifier is the iOS app's (APPLE-1); the Android app has an application id (ANDROID-1)")
            }
            val actual = device.installed.identity()[identity.words]
                ?: fail("the platform gives no ${identity.words} of the installed app")
            if (actual != expected) fail("the installed app's ${identity.words} is `$actual`, expected `$expected`")
        }

        // 184 `the app uses only the platform permissions:` (table column `permission`).
        r.step(184, emulatorOnly = true) {
            val t = table
            if (t.isEmpty() || t[0] != listOf("permission")) {
                fail(
                    "the table's columns are ${t.firstOrNull()?.joinToString {
                        "`$it`"
                    } ?: "none"}; step 184 has the one column `permission`"
                )
            }
            val expected = t.drop(1).map { it[0].trim() }
            val actual = device.installed.permissions()
            val extra = actual.filter { it !in expected }.distinct()
            val missing = expected.filter { it !in actual }.distinct()
            if (extra.isNotEmpty() || missing.isNotEmpty()) {
                fail(
                    buildList {
                        if (extra.isNotEmpty()) add("the installed app requests ${extra.joinToString()}, which the table does not name")
                        if (missing.isNotEmpty()) add("it does not request ${missing.joinToString()}, which the table names")
                    }.joinToString("; ") + " (it requests ${actual.joinToString().ifEmpty { "nothing" }})"
                )
            }
        }

        // 263 `the installed app runs on {text} and newer`.
        r.step(263, emulatorOnly = true) {
            val text = param<String>(0)
            val major = Regex("""^Android (\d+)$""").find(text.trim())?.groupValues?.get(1)?.toInt()
                ?: fail("`$text` is no version of Android (`Android <n>`): the Android app declares an Android version")
            val expected =
                API_LEVELS[major] ?: fail("Android $major is not a version from Android 10 on that the harness knows the API level of")
            val actual = device.installed.minSdk()
            if (actual != expected) {
                val name = API_LEVELS.entries.firstOrNull { it.value == actual }?.let { "Android ${it.key}" } ?: "API level $actual"
                fail("the installed app runs on $name (API level $actual) and newer, expected Android $major (API level $expected)")
            }
        }

        // 259 `{kept} is/are( not) part of the device's backup`.
        r.step(259, emulatorOnly = true) { backup(this) }

        // 60 `the device restarts`: the process ends without state; the platform goes on with the app's work.
        r.step(60, emulatorOnly = true) { run.appCode { device.process.restartDevice() } }

        // 211 `the device runs Android {n}`: the runner picked the system image by the device tag.
        r.step(211, emulatorOnly = true) {
            val n = param<Double>(0)
            if (n < ANDROID_10 || n != Math.rint(n)) fail("Android ${arg(0).text} is no whole major version from 10 on (ANDROID-1)")
            val major = Build.VERSION.RELEASE.substringBefore('.').toIntOrNull()
            if (major != n.toInt()) {
                fail("the device runs Android ${Build.VERSION.RELEASE} (API ${Build.VERSION.SDK_INT}), expected Android ${n.toInt()}")
            }
        }

        // 212 `the device has no Google Play services`: the system image's packages, as the shell sees them.
        r.step(212, emulatorOnly = true) {
            val packages = device.installed as? SystemPackages
                ?: fail("this run's device cannot read the system image's packages")
            if (packages.installed(PLAY_SERVICES)) {
                fail("the device has Google Play services ($PLAY_SERVICES), expected a system image without them")
            }
        }

        // 213 `the platform refuses the app's data-sync foreground jobs`.
        r.step(213, emulatorOnly = true) { run.appCode { device.jobs.refuseForeground() } }

        // 219 `the device loses power while the app stores the map/elevation tile {key}`: as step 61
        // (one end armed for a tile at a time), then a restart.
        r.step(219, emulatorOnly = true) {
            val kind = if (alt(0) == "map") StoredFormats.MAP else StoredFormats.ELEVATION
            val key = param<TileKeyH>(0)
            val path = StoredFormats.tilePath(kind, key)
            val armed = world.storage.armedEnds.firstOrNull { it.matches(java.io.File(path)) }
            if (armed != null) fail("an end is already armed for ${armed.what}")
            val process = device.process
            world.storage.armTileEnd(kind, key, powerLoss = true) {
                Handler(Looper.getMainLooper()).postAtFrontOfQueue { process.restartDevice() }
            }
        }

        // 252 `the app is shown in split screen with about one-third/half/two-thirds of the screen` (σ).
        r.step(252, emulatorOnly = true) {
            val share = when (alt(0)) {
                "one-third" -> 1.0 / 3
                "half" -> 0.5
                else -> 2.0 / 3
            }
            run.appCode { device.window.split(share) }
        }

        // 253 `the app is shown in a free window of {n} × {n} pt` (σ).
        r.step(253, emulatorOnly = true) {
            val width = wholePt(this, 0)
            val height = wholePt(this, 1)
            run.appCode { device.window.free(width, height) }
        }
    }

    // --- 181, 244 ------------------------------------------------------------------------------

    /**
     * Step 181: the notification that the platform shows with a progress bar has the title, the
     * text, and a bar at the text's share (within 1 percentage point, the text's rounding), in the
     * channel of that name when the step names one.
     */
    private fun progressShows(c: StepContext) {
        val title = c.param<String>(0)
        val progress = c.param<String>(1)
        val n = c.device.notices.progress() ?: c.fail("no progress notification is shown, expected one with the title `$title`")
        val actualTitle = n.extras.getCharSequence(Notification.EXTRA_TITLE)?.toString()
        val actualText = n.extras.getCharSequence(Notification.EXTRA_TEXT)?.toString()
        if (actualTitle != title) c.fail("the progress notification shows the title `$actualTitle`, expected `$title` (${describe(n)})")
        if (actualText !=
            progress
        ) {
            c.fail("the progress notification shows the progress `$actualText`, expected `$progress` (${describe(n)})")
        }
        val share = PERCENT.find(progress)?.groupValues?.get(1)?.replace(',', '.')?.toDouble()
        if (share != null) {
            val max = n.extras.getInt(Notification.EXTRA_PROGRESS_MAX, 0)
            if (n.extras.getBoolean(Notification.EXTRA_PROGRESS_INDETERMINATE, false) || max <= 0) {
                c.fail("the progress notification's bar shows no share (indeterminate), expected $progress")
            }
            val bar = 100.0 * n.extras.getInt(Notification.EXTRA_PROGRESS, 0) / max
            if (abs(bar - share) >=
                1.0
            ) {
                c.fail("the progress notification's bar stands at ${"%.1f".format(bar)} %, expected the share of `$progress`")
            }
        }
        if (c.has(2)) {
            val name = c.param<String>(2)
            val channel = n.channelId?.let { c.device.notices.channel(it) }
            val actual = channel?.name?.toString()
            if (actual != name) c.fail("the progress notification is in the channel `${actual ?: n.channelId}`, expected `$name`")
        }
    }

    /**
     * Step 244: the progress notification is ongoing (`FLAG_ONGOING_EVENT`: the app asks that the
     * user cannot swipe it away; from Android 14 on the platform lets the user dismiss a foreground
     * job's notification all the same, which the app cannot change) and silent: its channel has no
     * sound and no vibration and does not pop up (an importance below high), and it has no
     * full-screen intent.
     */
    private fun ongoingAndSilent(c: StepContext) {
        val n = c.device.notices.progress() ?: c.fail("no progress notification is shown, expected an ongoing and silent one")
        val channel = n.channelId?.let { c.device.notices.channel(it) }
            ?: c.fail("the progress notification has no channel that the platform holds (`${n.channelId}`)")
        val faults = buildList {
            if (n.flags and Notification.FLAG_ONGOING_EVENT == 0) add("it is not ongoing (the user can swipe it away)")
            if (channel.sound != null) add("its channel `${channel.name}` has the sound ${channel.sound}")
            if (channel.shouldVibrate()) add("its channel `${channel.name}` vibrates")
            if (channel.importance >= NotificationManager.IMPORTANCE_HIGH) {
                add("its channel `${channel.name}` has the importance ${channel.importance} (high: it pops up)")
            }
            if (n.fullScreenIntent != null) add("it has a full-screen intent (it pops up)")
        }
        if (faults.isNotEmpty()) c.fail("the progress notification is not ongoing and silent: ${faults.joinToString("; ")}")
    }

    private fun describe(n: Notification): String {
        val title = n.extras.getCharSequence(Notification.EXTRA_TITLE)
        val text = n.extras.getCharSequence(Notification.EXTRA_TEXT)
        val max = n.extras.getInt(Notification.EXTRA_PROGRESS_MAX, 0)
        val bar = if (n.extras.getBoolean(Notification.EXTRA_PROGRESS_INDETERMINATE, false)) {
            "indeterminate"
        } else {
            "${n.extras.getInt(Notification.EXTRA_PROGRESS, 0)}/$max"
        }
        return "title `$title`, text `$text`, bar $bar, channel `${n.channelId}`"
    }

    // --- 259 -----------------------------------------------------------------------------------

    /**
     * Step 259 (PRIVACY-3): part, a cloud backup or a device transfer would take at least one file
     * that holds the data; not part, neither would take any. The scenario first makes the app
     * store such data: without a file that holds it the step fails, so that "not part" cannot hold
     * because nothing was stored.
     */
    private fun backup(c: StepContext) {
        val kept = c.param<Kept>(0)
        val not = c.opt(0)
        val reader = c.device.installed as? BackupFiles
        if (reader == null) {
            val part = c.device.installed.backup(kept)
            if (part == not) c.fail("${kept.words} ${if (part) "are" else "are not"} part of the device's backup")
            return
        }
        val taken = reader.backupFiles(kept)
        if (taken.files.isEmpty()) {
            c.fail(
                "no file of the app holds ${kept.words} now, so the step cannot tell whether the backup would take them: the scenario stores such data first"
            )
        }
        val any = (taken.cloud + taken.transfer).distinct()
        if (not && any.isNotEmpty()) {
            c.fail(
                "${kept.words} are part of the device's backup, expected not: " +
                    listOfNotNull(
                        taken.cloud.takeIf { it.isNotEmpty() }?.let { "a backup takes ${it.joinToString()}" },
                        taken.transfer.takeIf { it.isNotEmpty() }?.let { "a transfer takes ${it.joinToString()}" }
                    ).joinToString("; ")
            )
        }
        if (!not && any.isEmpty()) {
            c.fail(
                "${kept.words} are not part of the device's backup, expected them to be: neither a backup nor a transfer takes ${taken.files.joinToString()}"
            )
        }
    }

    // --- 253 -----------------------------------------------------------------------------------

    /** Parameter [i] as a whole, positive number of pt (Android's sizes are whole dp). */
    private fun wholePt(c: StepContext, i: Int): Int {
        val v = c.param<Double>(i)
        if (v <= 0 || v != Math.rint(v)) c.fail("a window's size on Android is a whole number of dp above 0, not ${c.arg(i).text} pt")
        return v.toInt()
    }
}
