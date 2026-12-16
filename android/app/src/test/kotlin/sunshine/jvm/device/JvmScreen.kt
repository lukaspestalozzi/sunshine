package sunshine.jvm.device

import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import sunshine.harness.device.Device

/**
 * The screen on the JVM (design D6.2, spike S6). Package 02 writes the plain shot: the activity's
 * window drawn by its own views into a bitmap of the screen's size, on black where it draws
 * nothing. Package 12 composes every window (dialogs with their dimming) at its place and the
 * system bars' areas as the device profile's insets say; that composition is a model and is
 * documented there.
 */
class JvmScreen(private val device: JvmDevice) : Device.Screen {
    private val metrics get() = device.process.app.resources.displayMetrics

    override fun shot(): Bitmap {
        val bitmap = Bitmap.createBitmap(widthPx, heightPx, Bitmap.Config.ARGB_8888)
        val canvas = Canvas(bitmap)
        canvas.drawColor(Color.BLACK)
        device.process.activity?.window?.peekDecorView()?.draw(canvas)
        return bitmap
    }

    override val widthPx: Int get() = metrics.widthPixels

    override val heightPx: Int get() = metrics.heightPixels

    override val density: Float get() = metrics.density

    /** The system bars' insets: none until package 08 dispatches the device profile's. */
    override val insets: Device.InsetsPx get() = Device.InsetsPx(0, 0, 0, 0)
}
