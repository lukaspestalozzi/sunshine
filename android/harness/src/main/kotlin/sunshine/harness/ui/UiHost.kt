package sunshine.harness.ui

import android.graphics.Bitmap
import sunshine.harness.device.Device
import sunshine.harness.side.UiSource

/**
 * What the reading of the screen needs where it runs (change emulator-driver, O4): the app's user
 * interface, the screen's density and insets, its shots and the `Overlay opacity`. The scenario's
 * run is one ([sunshine.harness.run.ScenarioRun]); the agent is another, in the app's process,
 * where step 239 judges each frame of the map between two frames and sends only the verdict.
 */
interface UiHost {
    /** The app's user interface as the reader reads it. */
    val ui: UiSource

    /** px per pt. */
    val density: Float

    /** The system bars' insets of the app's window, in px. */
    val insets: Device.InsetsPx

    /** What the screen shows now ([Device.Screen.shot]). */
    fun shot(): Bitmap

    /** Step 239's shot of the frame just drawn ([Device.Screen.frameShot]). */
    fun frameShot(): Bitmap

    /** The `Overlay opacity` stored now, in % (OVL-5); fails the step when the app is not running. */
    fun overlayOpacityPercent(): Int
}
