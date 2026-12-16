package sunshine.harness.steps

import android.content.pm.PackageManager
import android.content.res.Configuration
import android.os.Build
import android.os.Handler
import android.os.Looper
import java.time.ZoneId
import java.util.Locale
import java.util.WeakHashMap
import sunshine.harness.geo.TileKeyH
import sunshine.harness.run.DeviceSetting
import sunshine.harness.run.Registry
import sunshine.harness.run.StepContext
import sunshine.harness.world.StoredFormats
import sunshine.harness.world.World

/**
 * The device's steps (package 08): the time zone (2), the window, rotation, text size, settings
 * and language (44 to 46, 48, 49, 210), the background and the foreground (55, 56), the screen
 * (57), the ends of the process (58, 59, 61, 254) and the update (209). Each acts through the
 * `Device` of the run, so that the JVM's models (`JvmWindow`, `JvmLifecycle`, `JvmJobs`) and the
 * emulator's platform serve the same definition. Checks read the state at idle and never wait.
 *
 * **The JVM's models** (STEPS.md 4.8), documented in full in their files under
 * `app/src/test/kotlin/sunshine/jvm/device/`:
 * - steps 44 and 45: the default profile's system bars (status bar 24 dp at the top; three-button
 *   navigation bar 48 dp at the bottom, on the right of a phone in landscape), a rotation and a
 *   change of the window as a configuration change (`JvmWindow`, `JvmLifecycle`);
 * - steps 58, 59, 61 and 254: the end of the process without callbacks, with the saved state of
 *   the last stop or none, a force stop (`JvmAppProcess`); the job scheduler, which starts the
 *   work that a process end stopped again and holds it after a force stop until the next launch
 *   (`JvmJobs`);
 * - step 57: the screen off stops the activity, on resumes it if it was in front (`JvmLifecycle`);
 * - step 209: the same app with a higher version code (`JvmLifecycle`).
 * Steps 2, 46, 48, 49 and 210 set the platform's own configuration and settings (Robolectric's
 * qualifiers, font scale, `Settings`, accessibility manager, default zone): no model.
 *
 * The steps that need the emulator (STEPS.md 4.8: 60, 211, 212, 213, 219, 252, 253) are
 * registered here as emulator only, so that the registry is complete; the JVM run never reaches
 * them, and package 32 replaces their registration.
 */
fun deviceSteps(r: Registry) = DeviceSteps.register(r)

/**
 * A window whose display density a run sets before the launch (step 210): `Device.Window` has no
 * member for it, so the part that can do it implements this too (the JVM's `JvmWindow`; the
 * emulator's by `wm density`).
 */
interface DisplayDensity {
    /** The display's density in dpi; the window's size in dp stays (SPEC 0.2). */
    fun density(dpi: Int)
}

private object DeviceSteps {
    /** Android's font scales: the smallest and the largest that the system offers (ANDROID-3). */
    private const val SMALLEST_TEXT_PERCENT = 85.0
    private const val LARGEST_TEXT_PERCENT = 200.0

    /** The dpi of 1 px a pt. */
    private const val BASE_DPI = 160.0

    /** The screen of each scenario that turned it off (step 57); the default is on (STEPS.md 4.1). */
    private val screenOff = WeakHashMap<World, Boolean>()

    fun register(r: Registry) {
        // 2 `the device's time zone is {zone}`: before the first launch the zone the app starts in;
        // later the device's zone changes now, and the app takes it at its next return or launch (CLOCK-1).
        r.step(2) {
            val zone = param<ZoneId>(0)
            try {
                world.clock.setDeviceZone(zone)
            } catch (e: IllegalArgumentException) {
                fail("the scenario's start cannot be read in $zone: ${e.message}")
            }
            run.appCode { device.window.zone(zone) }
        }

        // 44 `the window is {n} × {n} pt( with the insets {insets})` (σ): the window's size, later a change of it (VIEW-4).
        r.step(44) {
            if (has(2)) fail("insets are written only on the web: the apps have their system bars' insets (STEPS.md step 44)")
            val width = wholePt(this, 0)
            val height = wholePt(this, 1)
            run.appCode { device.window.size(width, height) }
        }

        // 45 `the device is rotated to portrait/landscape` (σ): width and height swap, the insets turn.
        r.step(45) {
            val landscape = alt(0) == "landscape"
            val now = device.process.app.resources.configuration.orientation == Configuration.ORIENTATION_LANDSCAPE
            if (now == landscape) fail("the device is already in ${alt(0)}, so it cannot be rotated to it")
            run.appCode { device.window.rotate(landscape) }
        }

        // 46 `the text size is {n} %`: Android's font scale (LOOK-5, ANDROID-3).
        r.step(46) {
            val percent = param<Double>(0)
            if (percent < SMALLEST_TEXT_PERCENT || percent > LARGEST_TEXT_PERCENT) {
                fail(
                    "Android's font scale runs from ${SMALLEST_TEXT_PERCENT.toInt()} % to ${LARGEST_TEXT_PERCENT.toInt()} % " +
                        "(ANDROID-3: every font scale that the system offers), so it cannot be ${arg(0).text} %"
                )
            }
            run.appCode { device.window.textScale(percent) }
        }

        // 48 `the device's {setting} is on/off`.
        r.step(48) {
            val setting = param<DeviceSetting>(0)
            val on = alt(0) == "on"
            run.appCode {
                if (setting == DeviceSetting.DARK_MODE) device.window.dark(on) else device.window.setting(setting, on)
            }
        }

        // 49 `the device's language is {text}`: that language with its region's formats (PRIN-7).
        r.step(49) {
            val name = param<String>(0)
            val tag =
                languageTag(name) ?: fail("the device offers no language named `$name` (its English name, such as `German (Switzerland)`)")
            run.appCode { device.window.language(tag) }
        }

        // 55 `the app goes to the background`: the user leaves the app without closing it.
        r.step(55) {
            if (!device.process.running) fail("the app is not running, so it cannot go to the background")
            if (!device.process.inFront) fail("the app is not in front, so it cannot go to the background")
            run.appCode { device.process.toBackground() }
        }

        // 56 `the app returns to the foreground`: the user comes back to the app; after step 59 the
        // platform restores it from its saved state (VIEW-4), which is no launch.
        r.step(56) {
            val process = device.process
            if (!world.clock.launched) fail("the app has not been started in this scenario, so it cannot return to the foreground")
            if (process.running && process.inFront) fail("the app is already in front, so it cannot return to the foreground")
            if (screenOff[world] == true) fail("the screen is off, so the app cannot return to the foreground")
            if (process.running) {
                // The app takes the device's zone at its return itself (CLOCK-1: the app's Clock.refreshZone).
                run.appCode { process.toForeground() }
            } else {
                // A new process reads the device's zone; the platform restores the task with its saved state.
                world.clock.s.refreshZone()
                run.appCode { process.launch() }
            }
        }

        // 57 `the screen turns off/on`.
        r.step(57) {
            val off = alt(0) == "off"
            val isOff = screenOff[world] == true
            if (off == isOff) fail("the screen is already ${alt(0)}")
            screenOff[world] = off
            run.appCode { if (off) device.process.screenOff() else device.process.screenOn() }
        }

        // 58 `the app's process ends`: the platform ends it now, without telling the app; it keeps
        // the saved state that it holds and goes on with the background work it owes the app.
        r.step(58) {
            if (!device.process.running) fail("the app is not running, so its process cannot end")
            run.appCode { device.process.endProcess(keepState = true) }
        }

        // 59 `the platform ends the app in the background`: step 55 if the app is in front, then the end with the saved state kept.
        r.step(59) {
            val process = device.process
            if (!process.running) fail("the app is not running, so the platform cannot end it")
            run.appCode {
                if (process.inFront) process.toBackground()
                process.endProcess(keepState = true)
            }
        }

        // 61 `the app's process ends while it stores the map/elevation tile {key}`: arms the end,
        // which comes during the app's next write of that tile, after part of it is written (KEEP-2).
        r.step(61) {
            val kind = if (alt(0) == "map") StoredFormats.MAP else StoredFormats.ELEVATION
            val key = param<TileKeyH>(0)
            val path = StoredFormats.tilePath(kind, key)
            val armed = world.storage.armedEnds.firstOrNull { it.matches(java.io.File(path)) }
            if (armed != null) fail("an end is already armed for ${armed.what}")
            val process = device.process
            world.storage.armTileEnd(kind, key, powerLoss = false) {
                // On the writing thread: the end comes first on the main thread, before anything that is queued there.
                Handler(Looper.getMainLooper()).postAtFrontOfQueue {
                    if (process.running) process.endProcess(keepState = true)
                }
            }
        }

        // 209 `the app is updated to a newer version`: while the app is closed; its data are kept (KEEP-1, STATE-4).
        r.step(209) {
            if (device.process.running) fail("the app is running; an update is installed while it is closed")
            run.appCode { device.process.update() }
        }

        // 210 `the display has {n} pixels per pt`: before the launch; the window's size in pt stays (SPEC 0.2).
        r.step(210) {
            val scale = param<Double>(0)
            if (world.clock.launched) fail("the display's density is set before the launch")
            val dpi = scale * BASE_DPI
            if (scale <= 0 || dpi != Math.rint(dpi)) {
                fail(
                    "Android's density is a whole number of dpi (160 a pixel per pt), and ${arg(
                        0
                    ).text} pixels per pt is ${dpi.toFloat()} dpi"
                )
            }
            val window = device.window as? DisplayDensity ?: fail("this run's window cannot set the display's density")
            run.appCode { window.density(dpi.toInt()) }
        }

        // 254 `the user force-stops the app`: in the system settings, so the app is in the background
        // first; the process ends and the platform discards the saved state; the next start is a launch.
        r.step(254) {
            val process = device.process
            if (!world.clock.launched) fail("the app has not been started in this scenario, so it cannot be force-stopped")
            run.appCode {
                if (process.running && process.inFront) process.toBackground()
                process.forceStop()
            }
        }

        // The steps that need the emulator (STEPS.md 4.8); package 32 replaces these registrations.
        emulatorSteps(r)
    }

    private fun emulatorSteps(r: Registry) {
        // 60 `the device restarts`.
        r.step(60, emulatorOnly = true) { run.appCode { device.process.restartDevice() } }

        // 211 `the device runs Android {n}`: the runner picked the system image by the device tag.
        r.step(211, emulatorOnly = true) {
            val n = param<Double>(0)
            if (n < ANDROID_10 || n != Math.rint(n)) fail("Android ${arg(0).text} is no whole major version from 10 on (ANDROID-1)")
            val major = Build.VERSION.RELEASE.substringBefore('.').toIntOrNull()
            if (major !=
                n.toInt()
            ) {
                fail("the device runs Android ${Build.VERSION.RELEASE} (API ${Build.VERSION.SDK_INT}), expected Android ${n.toInt()}")
            }
        }

        // 212 `the device has no Google Play services`.
        r.step(212, emulatorOnly = true) {
            val installed =
                try {
                    device.process.app.packageManager.getPackageInfo(PLAY_SERVICES, 0)
                    true
                } catch (e: PackageManager.NameNotFoundException) {
                    false
                }
            if (installed) fail("the device has Google Play services ($PLAY_SERVICES), expected a system image without them")
        }

        // 213 `the platform refuses the app's data-sync foreground jobs`.
        r.step(213, emulatorOnly = true) { run.appCode { device.jobs.refuseForeground() } }

        // 219 `the device loses power while the app stores the map/elevation tile {key}`: as step 61, then a restart.
        r.step(219, emulatorOnly = true) {
            val kind = if (alt(0) == "map") StoredFormats.MAP else StoredFormats.ELEVATION
            val process = device.process
            world.storage.armTileEnd(kind, param<TileKeyH>(0), powerLoss = true) {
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

    /** Parameter [i] as a whole, positive number of pt (Android's sizes are whole dp). */
    private fun wholePt(c: StepContext, i: Int): Int {
        val v = c.param<Double>(i)
        if (v <= 0 || v != Math.rint(v)) c.fail("a window's size on Android is a whole number of dp above 0, not ${c.arg(i).text} pt")
        return v.toInt()
    }

    /** The BCP 47 tag of the language whose English name is [name], such as `German (Switzerland)`. */
    fun languageTag(name: String): String? =
        Locale.getAvailableLocales().firstOrNull { it.getDisplayName(Locale.US) == name }?.toLanguageTag()

    private const val ANDROID_10 = 10.0
    private const val PLAY_SERVICES = "com.google.android.gms"
}
