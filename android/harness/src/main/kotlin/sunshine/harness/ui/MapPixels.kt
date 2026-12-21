package sunshine.harness.ui

import android.graphics.Bitmap
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Rect
import sunshine.app.testhook.SunshineSemantics
import sunshine.app.testhook.TestIds
import sunshine.harness.run.StepFailed
import sunshine.harness.run.Target
import sunshine.harness.ui.MapRead.Companion.CHANNEL
import sunshine.harness.ui.MapRead.Companion.FLOATING
import sunshine.harness.ui.MapRead.Companion.SHADOW_PT
import sunshine.harness.ui.MapRead.Companion.SUN
import sunshine.harness.ui.MapRead.Companion.SUN_LINE_HALF_WIDTH_PT
import sunshine.harness.ui.MapRead.Companion.hex
import sunshine.harness.ui.MapRead.Companion.lineEnd
import sunshine.harness.ui.MapRead.Counted
import sunshine.harness.ui.MapRead.FrameJudgement
import sunshine.harness.ui.MapRead.Palette
import sunshine.harness.ui.MapRead.Shape

/**
 * The map's counted pixels and their classes (STEPS.md 6.12, as [MapRead] describes them) over a
 * [UiHost]: in the harness's run, and in the agent, which judges each frame of the map for step
 * 239 between two frames and sends only the verdict (change emulator-driver, O4).
 */
class MapPixels(private val host: UiHost) {
    private val tree = Tree(host)
    private val d: Float get() = host.density

    /** `#map`, which the counted pixels lie in. */
    private fun mapNode(): Node = Locate(tree).oneOrNull(Target.Id(TestIds.MAP))
        ?: throw StepFailed("no `#map` on the screen, and the map's gestures act on the map")

    /** The crosshair, the centre of `#map`'s box, on the screen in px. */
    private fun crosshair(): Offset = mapNode().boundsPx.center

    /** The map's counted pixels now, from a new shot, or from [given]. */
    fun counted(given: Bitmap? = null): Counted {
        val map = mapNode()
        val shot = given ?: host.shot()
        val insets = host.insets
        val screenBox = Rect(
            insets.left.toFloat(),
            insets.top.toFloat(),
            (shot.width - insets.right).toFloat(),
            (shot.height - insets.bottom).toFloat()
        )
        val box = map.visiblePx.intersect(screenBox)
        val counted = Counted(shot, box)
        for (shape in leftOut()) counted.leaveOut(shape)
        return counted
    }

    /** What 6.12 leaves out of the counted pixels now, on the screen in px. */
    fun leftOut(): List<Shape> {
        val nodes = tree.nodes()
        val margin = 2f * d
        val shapes = ArrayList<Shape>()
        fun box(id: String, extra: Float) {
            for (n in nodes) {
                if (n.id == id && n.ui.sizePx.width > 0 &&
                    n.ui.sizePx.height > 0
                ) {
                    shapes += Shape.Box(n.visiblePx.inflate(extra))
                }
            }
        }
        box(TestIds.CROSSHAIR, margin)
        box(TestIds.SUN_SYMBOL, margin)
        box(TestIds.POSITION_DOT, margin)
        box(TestIds.POSITION_ACCURACY, margin)
        for (line in nodes.filter { it.id == TestIds.SUN_LINE && it.ui.sizePx.width > 0 && it.ui.sizePx.height > 0 }) {
            val azimuth = line.state(SunshineSemantics.Azimuth)
            val length = line.state(SunshineSemantics.Length)
            if (azimuth == null || length == null) {
                shapes += Shape.Box(line.visiblePx.inflate(margin))
            } else {
                val from = crosshair()
                shapes += Shape.Segment(from, lineEnd(from, azimuth, length * d), margin + SUN_LINE_HALF_WIDTH_PT * d)
            }
        }
        for (id in FLOATING) box(id, SHADOW_PT * d)
        return shapes
    }

    /**
     * Step 239's judgement of the frame just drawn ([sunshine.harness.device.Device.Screen.frameShot], on the main
     * thread): its counted pixels, and the first one of no class.
     */
    fun judgeFrame(): FrameJudgement {
        val palette = Palette(host.overlayOpacityPercent())
        val counted = counted(host.frameShot())
        var n = 0
        var failure: String? = null
        counted.forEach { x, y, c ->
            n++
            if (failure == null && palette.classOf(c) == null) {
                failure = "the pixel at ${counted.ptOf(x, y, d)} is ${hex(c)}, which is neither sun (${hex(SUN)}), shade " +
                    "(${hex(palette.shade)}) nor the unknown hatching (a mix of ${hex(palette.fog)} and ${hex(palette.hatch)}), " +
                    "±$CHANNEL " +
                    "per channel at an `Overlay opacity` of ${palette.opacityPercent} %"
            }
        }
        if (n == 0) failure = "no pixel of the map is counted (6.12): nothing of the map is drawn outside what 6.12 leaves out"
        return FrameJudgement(n, failure)
    }
}
