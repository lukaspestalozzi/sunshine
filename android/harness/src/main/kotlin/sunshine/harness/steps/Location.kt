package sunshine.harness.steps

import android.Manifest
import sunshine.harness.device.Device
import sunshine.harness.device.NotYet
import sunshine.harness.geo.Position
import sunshine.harness.run.AccessWord
import sunshine.harness.run.Accuracy
import sunshine.harness.run.AnswerWord
import sunshine.harness.run.Count
import sunshine.harness.run.InstantSpec
import sunshine.harness.run.Registry
import sunshine.harness.run.StepContext

/**
 * The steps of location (package 07; STEPS.md 6.4 but 30, which needs the emulator): the location
 * switch (25), the access (26), positions (27, 28), the permission dialogs (29, 31, 256), the app's
 * request for positions (32, 204, 205), the positions it took (206) and the heading (203).
 *
 * On the JVM the platform's side is a model (STEPS.md 4.8), written beside the device's part
 * (`JvmPositions`): Robolectric's `LocationManager` with its providers, and the permission dialogs
 * of Android 17 (API 37) as a harness window. The checks read the platform's side, never the app's
 * memory: the requests registered with the `LocationManager` (32, 205), the permissions that the
 * app declares or asks for (204), the dialog that is open (31, 256); 206 reads the positions that
 * the app reported to the hook (STEPS.md 4.6 item 8). Checks read at idle and never wait (5.2).
 */
fun locationSteps(r: Registry) = LocationSteps.register(r)

/**
 * What the location checks read of the platform beyond [Device.Positions] (STEPS.md 4.6 item 8):
 * the requests for positions that the platform holds for the app, the permissions the app asked
 * for, and the dialog that asks to allow notifications where the run models it. The JVM's part
 * implements it; the emulator's part (package 32) may, else the checks that need it say so.
 */
interface PositionsPlatform {
    /** Every request for positions that the platform holds for the app now, by provider. */
    fun requests(): List<PlatformRequest>

    /** Every set of permissions that the app asked the platform for, in order. */
    fun askedPermissions(): List<List<String>>

    /** The permissions that the installed app declares (its manifest), as the platform reads them. */
    fun declaredPermissions(): List<String>

    /** The platform's dialog that asks to allow notifications (step 31 on the JVM: a model). */
    val notificationDialog: Device.PermissionDialog
}

/** A dialog's model that tells, before the user answers, an answer that the open dialog does not offer. */
interface DialogChoices {
    /** Why the open dialog does not offer [answer], or null when it does. */
    fun notOffered(answer: AnswerWord): String?

    /**
     * Whether the platform's location dialog has a choice of precision at all: Android 12 and
     * later; the dialog of Android 10 and 11 has none (step 256 reads the app's request there).
     */
    fun choosesPrecision(): Boolean = true

    /**
     * Why no dialog came for the app's last request, where the platform can say so (the
     * emulator: the app's access when it asked, and a grant that the platform keeps), or null.
     * The steps that find no dialog add it to their message.
     */
    fun whyNotShown(): String? = null
}

/**
 * One request for positions as the platform holds it: its provider, whether it asks for the
 * highest accuracy (a request of [QUALITY_HIGH_ACCURACY], or the GPS provider), its interval and
 * its shortest interval in ms.
 */
data class PlatformRequest(val provider: String, val quality: Int, val intervalMs: Long, val minIntervalMs: Long) {
    /** The platform's highest accuracy (ANDROID-3, POS-5): satellite positioning, or a high-accuracy request. */
    val highestAccuracy: Boolean get() = provider == GPS || quality == QUALITY_HIGH_ACCURACY

    override fun toString() =
        "$provider (${QUALITIES[quality] ?: "quality $quality"}, every $intervalMs ms, at most one per $minIntervalMs ms)"

    companion object {
        const val GPS = "gps"
        const val QUALITY_HIGH_ACCURACY = 100
        const val QUALITY_BALANCED = 102
        const val QUALITY_LOW_POWER = 104
        private val QUALITIES = mapOf(
            QUALITY_HIGH_ACCURACY to "high accuracy",
            QUALITY_BALANCED to "balanced power",
            QUALITY_LOW_POWER to "low power"
        )
    }
}

/**
 * The texts of the platform's permission dialogs on Android 17 (API 37), in English (STEPS.md 4.1):
 * the JVM's model shows them, the emulator's definitions (package 32) find the dialogs by them.
 * Typographic apostrophes, as the platform writes them.
 */
object PermissionTexts {
    /** The location dialog that offers access (both precisions when the app asks for both). */
    const val LOCATION = "Allow Sunshine to access this device’s location?"

    /**
     * The location dialog for an app that asks for approximate access alone, as the emulator shows
     * it (change `emulator-dialog-providers`, CI run 50305817047): one precision, its own text.
     */
    const val LOCATION_APPROXIMATE = "Allow Sunshine to access this device’s approximate location?"

    /**
     * The location dialog for an app that holds approximate access and asks for precise access,
     * as the emulator shows it (round 4 of its self-test; the platform decides, risk R3).
     */
    const val LOCATION_UPGRADE = "Change Sunshine’s location access from approximate to precise?"
    const val PRECISE = "Precise"
    const val APPROXIMATE = "Approximate"
    const val WHILE_USING = "While using the app"
    const val ONLY_THIS_TIME = "Only this time"
    const val DONT_ALLOW = "Don’t allow"

    /** The dialog that asks to allow notifications (Android 13 and later). */
    const val NOTIFICATIONS = "Allow Sunshine to send you notifications?"
    const val ALLOW = "Allow"
}

private object LocationSteps {
    /** STEPS.md 6.4, step 27: the default accuracy of a reported position. */
    private const val DEFAULT_ACCURACY_M = 10.0
    private const val FULL_TURN_DEG = 360.0
    private const val FINE = "android.permission.ACCESS_FINE_LOCATION"
    private const val COARSE = "android.permission.ACCESS_COARSE_LOCATION"

    fun register(r: Registry) {
        // 25 `location is switched on/off on the device`: the device's location switch; the
        // platform tells the app as it does (its broadcasts), so the app's code may run.
        r.step(25) {
            val on = alt(0) == "on"
            run.appCode { device.positions.switch(on) }
        }

        // 26 `the app's location access is {access}`: before the launch the state the app starts
        // with; after it a change made outside the app, in the system settings (POS-2, POS-4).
        // `precise for this session only` is iOS's (STEPS.md 3.3): on Android no setting gives
        // it, only the dialog's "Only this time" (step 29).
        r.step(26) {
            val access = param<AccessWord>(0)
            if (access == AccessWord.PRECISE_THIS_SESSION) {
                fail(
                    "the access `${access.words}` is one of iOS (STEPS.md 3.3): on Android it is given " +
                        "only in the location permission dialog (step 29), never in the settings"
                )
            }
            run.appCode { device.positions.access = access }
        }

        // 27 `the device reports the position {position}( {accuracy})`: a position at S now (4.4),
        // 10 m by default; it reaches the app only through a request of the app (POS-5).
        r.step(27) {
            val position = param<Position>(0)
            val accuracy = if (has(1)) param<Accuracy>(1).metres else DEFAULT_ACCURACY_M
            if (accuracy != null && accuracy <= 0.0) fail("an accuracy of $accuracy m is not one that a device reports")
            run.appCode { device.positions.give(position, accuracy) }
        }

        // 28 `the device's last known position is {position}, received {duration} ago`: before the launch.
        r.step(28) {
            if (device.process.running) {
                fail("the device's last known position is set before the launch (STEPS.md 6.4), and the app is running")
            }
            device.positions.lastKnown(param<Position>(0), param<Long>(1))
        }

        // 29 `the user {answer} in the location permission dialog`: answers the open dialog (4.4).
        r.step(29) {
            val answer = param<AnswerWord>(0)
            val dialog = device.positions.dialog
            if (!dialog.shown()) {
                fail("the location permission dialog is not shown, so the user cannot answer it (`${answer.words}`)${why(dialog)}")
            }
            (dialog as? DialogChoices)?.notOffered(answer)?.let { fail(it) }
            run.appCode { dialog.choose(answer) }
        }

        // 31 `the location/notification permission dialog is( not) shown( with the text {text})`.
        r.step(31) { dialogShown(this) }

        // 32 `the app is( not) receiving position updates`: a running request for positions (POS-5),
        // as the platform holds it, while the app has location access.
        r.step(32) {
            val not = opt(0)
            val platform = platformOf(this)
            val requests = platform.requests()
            val access = device.positions.access
            val receiving = requests.isNotEmpty() && access.grants()
            if (not && receiving) {
                fail("the app is receiving position updates, expected it not to be: the platform holds ${requests.joinToString("; ")}")
            }
            if (!not && !receiving) {
                // Without access the platform takes no request at all (a SecurityException): the access is the cause.
                fail(
                    if (!access.grants()) {
                        "the app is not receiving position updates, expected it to be: its location access is ${access.words}"
                    } else {
                        "the app is not receiving position updates, expected it to be: the platform holds no request for positions"
                    }
                )
            }
        }

        // 203 `the device reports the heading {angle}`: from now on, through the platform's sensors.
        r.step(203) {
            val angle = param<Double>(0)
            if (angle < 0.0 || angle >= FULL_TURN_DEG) {
                fail("a heading of $angle° is not one that a device reports (0° up to 360°, 0° = north, clockwise)")
            }
            run.appCode { device.positions.heading(angle) }
        }

        // 204 `the app has( not) asked for location access in the background`.
        r.step(204) {
            val not = opt(0)
            val platform = platformOf(this)
            val background = Manifest.permission.ACCESS_BACKGROUND_LOCATION
            val declared = background in platform.declaredPermissions()
            val requested = platform.askedPermissions().any { background in it }
            val asked = declared || requested
            val where = listOfNotNull(if (declared) "its manifest declares it" else null, if (requested) "it asked for it" else null)
            if (not &&
                asked
            ) {
                fail(
                    "the app has asked for location access in the background ($background: ${where.joinToString(
                        ", "
                    )}), expected it not to"
                )
            }
            if (!not && !asked) fail("the app has not asked for location access in the background ($background), expected it to")
        }

        // 205 `the app's request for positions asks for the platform's highest accuracy`.
        r.step(205) {
            val requests = platformOf(this).requests()
            if (requests.isEmpty()) fail("the app has no running request for positions, expected one at the platform's highest accuracy")
            if (requests.none { it.highestAccuracy }) {
                fail("the app's request for positions asks for ${requests.joinToString("; ")}, expected the platform's highest accuracy")
            }
        }

        // 206 `the app has taken {count} position/positions( between {instant} and {instant})`.
        r.step(206) {
            val count = param<Count>(0)
            val taken = world.hook.positions
            val range = if (has(1)) instantOf(this, 1)..instantOf(this, 2) else null
            val counted = if (range == null) taken else taken.filter { it.atMs in range }
            if (!count.holds(counted.size)) {
                val within = range?.let { " between ${arg(1).text} and ${arg(2).text}" } ?: ""
                val at = counted.joinToString(", ") { "${it.atMs - world.clock.startMs} ms" }
                fail(
                    "the app has taken ${counted.size} position(s)$within${if (at.isEmpty()) "" else " (at $at after the start)"}, expected $count"
                )
            }
        }

        // 256 `the location permission dialog offers precise and approximate access`.
        r.step(256) {
            val dialog = device.positions.dialog
            if (!dialog.shown()) {
                fail("the location permission dialog is not shown, expected it to offer precise and approximate access${why(dialog)}")
            }
            if ((dialog as? DialogChoices)?.choosesPrecision() == false) {
                // Android 10 and 11 (STEPS.md row 256): the app's request names both permissions.
                val asked = platformOf(this).askedPermissions().lastOrNull { it.any { p -> p == FINE || p == COARSE } }
                if (asked == null || FINE !in asked || COARSE !in asked) {
                    fail(
                        "the platform's dialog has no choice of precision here, and the app's request for location " +
                            "names ${asked?.joinToString(", ") ?: "nothing"}, expected both $FINE and $COARSE"
                    )
                }
                return@step
            }
            if (!dialog.offersBothPrecisions()) {
                fail(
                    "the location permission dialog offers only one precision (`${dialog.text()}`), expected precise and approximate access"
                )
            }
        }
    }

    private fun dialogShown(c: StepContext) {
        val which = c.alt(0) ?: "location"
        val not = c.opt(0)
        val dialog = if (which == "location") c.device.positions.dialog else notificationDialog(c)
        val name = "the $which permission dialog"
        val shown = dialog.shown()
        if (not && shown) c.fail("$name is shown (`${dialog.text()}`), expected it not to be")
        if (!not && !shown) c.fail("$name is not shown, expected it to be${why(dialog)}")
        if (!not && c.has(0)) {
            val expected = c.param<String>(0)
            val actual = dialog.text()
            if (actual != expected) c.fail("$name shows the text `$actual`, expected `$expected`")
        }
    }

    /** What the platform says of a dialog that did not come ([DialogChoices.whyNotShown]), as the end of a message. */
    private fun why(dialog: Device.PermissionDialog): String = (dialog as? DialogChoices)?.whyNotShown()?.let { "; $it" } ?: ""

    /** The notification dialog: the run's model where it has one (the JVM), else the platform's own (emulator). */
    private fun notificationDialog(c: StepContext): Device.PermissionDialog =
        (c.device.positions as? PositionsPlatform)?.notificationDialog ?: c.device.notices.notifyDialog

    private fun platformOf(c: StepContext): PositionsPlatform = c.device.positions as? PositionsPlatform
        ?: throw NotYet("the platform's requests for positions and the app's permissions on the emulator", "32")

    /** An instant parameter, resolved against S and the request log. */
    private fun instantOf(c: StepContext, i: Int): Long {
        val spec = c.param<InstantSpec>(i)
        return c.world.clock.resolve(spec, c.world.log) ?: c.fail("${c.arg(i).text} has not happened yet")
    }

    /** Whether the access lets the app receive positions. */
    private fun AccessWord.grants(): Boolean =
        this == AccessWord.PRECISE || this == AccessWord.APPROXIMATE || this == AccessWord.PRECISE_THIS_SESSION
}
