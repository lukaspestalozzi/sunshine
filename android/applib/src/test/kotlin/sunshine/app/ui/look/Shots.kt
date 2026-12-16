package sunshine.app.ui.look

import android.graphics.Bitmap
import android.graphics.Canvas
import android.view.ViewGroup
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.PixelMap
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.graphics.compositeOver
import androidx.compose.ui.graphics.luminance
import androidx.compose.ui.graphics.toPixelMap
import androidx.compose.ui.test.SemanticsNodeInteraction
import androidx.compose.ui.test.junit4.ComposeTestRule
import kotlin.math.abs
import kotlin.math.max
import kotlin.math.roundToInt
import org.junit.Assert.assertTrue
import org.robolectric.Robolectric

// What the look's tests share: a surface of the app's look in an activity, and the pixels' checks.

/** Shows [content] on Paper in the app's look, in a new activity. */
internal fun ComposeTestRule.showLook(reducedMotion: Boolean = false, content: @Composable () -> Unit): ComponentActivity {
    val activity = Robolectric.buildActivity(ComponentActivity::class.java).setup().get()
    activity.setContent {
        SunshineTheme(reducedMotion = reducedMotion) {
            Box(Modifier.fillMaxSize().background(Palette.Paper)) { content() }
        }
    }
    waitForIdle()
    return activity
}

/**
 * What the app's composition in [activity] shows, drawn in software as the harness's composed shot
 * draws a window (Robolectric's `captureToImage` reads the window only): the root view of the
 * content, without the window's decor (a test activity has an action bar).
 */
internal fun ComposeTestRule.windowShot(activity: ComponentActivity): PixelMap = draw(activity).asImageBitmap().toPixelMap()

/** What [node] shows in the composition of [activity]: the shot within the node's bounds. */
internal fun ComposeTestRule.shot(activity: ComponentActivity, node: SemanticsNodeInteraction): PixelMap {
    val b = node.fetchSemanticsNode().boundsInRoot
    val bitmap = draw(activity)
    val left = b.left.roundToInt().coerceIn(0, bitmap.width - 1)
    val top = b.top.roundToInt().coerceIn(0, bitmap.height - 1)
    val right = b.right.roundToInt().coerceIn(left + 1, bitmap.width)
    val bottom = b.bottom.roundToInt().coerceIn(top + 1, bitmap.height)
    return bitmap.asImageBitmap().toPixelMap(startX = left, startY = top, width = right - left, height = bottom - top)
}

private fun ComposeTestRule.draw(activity: ComponentActivity): Bitmap {
    waitForIdle()
    val root = activity.findViewById<ViewGroup>(android.R.id.content).getChildAt(0)
    val bitmap = Bitmap.createBitmap(root.width, root.height, Bitmap.Config.ARGB_8888)
    runOnIdle { root.draw(Canvas(bitmap)) }
    return bitmap
}

/** Every pixel of the image. */
internal fun PixelMap.all(): List<Color> = (0 until height).flatMap { y -> (0 until width).map { x -> this[x, y] } }

/** The colour's channels, 0 to 255. */
internal fun Color.channels(): IntArray = intArrayOf((red * 255).roundToInt(), (green * 255).roundToInt(), (blue * 255).roundToInt())

/** Whether [p] is [c] within [tolerance] in each channel. */
internal fun near(p: Color, c: Color, tolerance: Int = 2): Boolean {
    val a = p.channels()
    val b = c.channels()
    return (0..2).all { abs(a[it] - b[it]) <= tolerance }
}

/** Whether [p] lies between [a] and [b], as an antialiased edge between them draws it. */
internal fun isMix(p: Color, a: Color, b: Color, tolerance: Int = 6): Boolean {
    val pc = p.channels()
    val ac = a.channels()
    val bc = b.channels()
    val axis = (0..2).maxBy { abs(bc[it] - ac[it]) }
    val span = bc[axis] - ac[axis]
    val t = if (span == 0) 0.0 else ((pc[axis] - ac[axis]).toDouble() / span).coerceIn(0.0, 1.0)
    return (0..2).all { abs(pc[it] - (ac[it] + t * (bc[it] - ac[it]))) <= tolerance }
}

/** The contrast ratio of WCAG 2 between two opaque colours. */
internal fun contrast(a: Color, b: Color): Double {
    val la = a.luminance().toDouble()
    val lb = b.luminance().toDouble()
    return (max(la, lb) + 0.05) / (minOf(la, lb) + 0.05)
}

/** The colour of [c] with its alpha as it shows on [ground]. */
internal fun shown(c: Color, ground: Color = Palette.Paper): Color = c.compositeOver(ground)

/**
 * Asserts that the image of [what] is drawn in [ink] on [ground] alone: every pixel is one of
 * them or an edge between them, and [ink] itself is drawn.
 */
internal fun assertDrawnIn(what: String, image: PixelMap, ink: Color, ground: Color) {
    val pixels = image.all()
    val stray = pixels.filterNot { isMix(it, ink, ground) }
    assertTrue("$what: ${stray.size} of ${pixels.size} pixels are neither $ink nor $ground, e.g. ${stray.take(3)}", stray.isEmpty())
    assertTrue("$what: $ink is drawn", pixels.any { near(it, ink) })
}
