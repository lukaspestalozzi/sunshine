package sunshine.harness.ui

import android.graphics.Bitmap
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Rect
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.ceil
import kotlin.math.cos
import kotlin.math.floor
import kotlin.math.hypot
import kotlin.math.max
import kotlin.math.min
import kotlin.math.pow
import kotlin.math.roundToInt
import kotlin.math.sin
import sunshine.app.testhook.SunshineSemantics
import sunshine.app.testhook.TestIds
import sunshine.harness.geo.Distance
import sunshine.harness.geo.Mercator
import sunshine.harness.geo.Position
import sunshine.harness.run.ScenarioRun
import sunshine.harness.run.StepFailed
import sunshine.harness.run.Target
import sunshine.harness.run.WallTime

/**
 * Reading the map, the overlay, the sun line, the strip and the position from the shot, the boxes
 * and the readable states (steps 141 to 162, 235 to 242; STEPS.md 6.12, 10.3).
 *
 * **Counted pixels (6.12).** The pixels of the map's visible box on the screen, less the system
 * bars' areas, less those within 2 pt of `#crosshair`, of the sun line, of `#sun-symbol`, of
 * `#position-dot` and of `#position-accuracy` (each by its box), and less those under a floating
 * element of STEPS.md 6.11 (by its visible box, with [SHADOW_PT] around it for its shadow, which
 * the element draws onto the map: a reading, GEN-6). The sun line is a line from the crosshair: it
 * is left out as the segment that its exposed azimuth and length give, widened by 2 pt and by
 * [SUN_LINE_HALF_WIDTH_PT] for the stroke; without those states, by its box. A pixel counts by its
 * centre.
 *
 * **Classes (6.12).** At the `Overlay opacity` stored now, over the white map tiles that the
 * harness serves: sun within ±8 per channel of #FFFFFF; shade within ±8 of Shade drawn over white
 * at the opacity; a pixel of the unknown hatching within ±8 of some mix of Fog and Hatch, both
 * drawn over white at the opacity ([Palette]).
 */
class MapRead(private val run: ScenarioRun) {
    private val gestures = Gestures(run)
    private val d: Float get() = run.device.screen.density

    /** The camera's centre and map zoom, from AppGraph (STEPS.md 4.6 item 3). */
    fun camera(): Pair<Position, Double> = gestures.camera()

    /** The crosshair, the centre of `#map`'s box, on the screen in px. */
    fun crosshair(): Offset = gestures.crosshair()

    /** The point on the screen, in px, that a step's `{point}` names (STEPS.md 3.5). */
    fun point(spec: sunshine.harness.run.PointSpec): Offset = gestures.point(spec)

    /** px per pt. */
    val density: Float get() = d

    // --- the overlay's pixels ----------------------------------------------------------------

    /** The `Overlay opacity` stored now, in %, from the app's settings (OVL-5). */
    fun opacityPercent(): Int {
        val process = run.device.process
        if (!process.running) throw StepFailed("the app is not running, so it has no `Overlay opacity`")
        return run.appCode { run.device.main.run { process.app.graph.settings.values.value.overlayOpacityPercent } }
    }

    /** The map's counted pixels now, from a new shot, or from [given] (see the class's comment). */
    fun counted(given: Bitmap? = null): Counted {
        val map = gestures.mapNode()
        val screen = run.device.screen
        val shot = given ?: screen.shot()
        val insets = screen.insets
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
        val nodes = run.tree.nodes()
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
        val palette = Palette(opacityPercent())
        val counted = counted(run.device.screen.frameShot())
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

    /** Step 239's judgement of one frame. */
    data class FrameJudgement(val counted: Int, val failure: String?)

    // --- the position dot --------------------------------------------------------------------------

    /** `#position-dot` with a size and a part on the screen, or null. */
    fun dotOrNull(): Node? = run.find.oneOrNull(Target.Id(TestIds.POSITION_DOT))?.takeIf { drawn(it) }

    /** The centre of `#position-dot`'s box on the screen in px, or null when it is not shown. */
    fun dotCentreOrNull(): Offset? = dotOrNull()?.boundsPx?.center

    /** The map position at the point [p] of the screen in px, by the camera now. */
    fun positionAt(p: Offset): Position {
        val (centre, zoom) = camera()
        val c = crosshair()
        return Mercator.at(centre, (p.x - c.x).toDouble() / d, (p.y - c.y).toDouble() / d, zoom)
    }

    /** Whether [node] is drawn at all: it has a size and a part on the screen. */
    fun drawn(node: Node): Boolean {
        val v = node.visiblePx
        return node.ui.sizePx.width > 0 && node.ui.sizePx.height > 0 && v.width > 0f && v.height > 0f
    }

    // --- the strip, the needle, the labels -----------------------------------------------------------

    /** The selected day's steps as `#time-tape-strip` exposes them (10.3, INFO-6, CLOCK-3, CLOCK-4). */
    fun strip(): Strip {
        val node = run.find.one(Target.Id(TestIds.TIME_TAPE_STRIP))
        val steps = node.state(SunshineSemantics.Steps)
            ?: throw StepFailed("`#time-tape-strip` has no readable state `steps` (STEPS.md 10.3)")
        if (steps.isEmpty()) throw StepFailed("`#time-tape-strip` has no steps: the selected day has none")
        return Strip.of(steps.map { it.startMs }, steps.map { it.state }, run.world.clock.appZone())
    }

    /** The exact time under the needle (`needle-time` of `#time-tape`, 10.3). */
    fun needleMs(): Long = run.find.one(Target.Id(TestIds.TIME_TAPE)).state(SunshineSemantics.NeedleTime)
        ?: throw StepFailed("`#time-tape` has no readable state `needle-time` (STEPS.md 10.3)")

    /** The time tape's hour labels (`hour-labels` of `#time-tape`, 10.3). */
    fun hourLabels(): List<String> = run.find.one(Target.Id(TestIds.TIME_TAPE)).state(SunshineSemantics.HourLabels)
        ?: throw StepFailed("`#time-tape` has no readable state `hour-labels` (STEPS.md 10.3)")

    /** The instant of [time] on [date] in the app's zone (STEPS.md 3.2). */
    fun instantOn(date: LocalDate, time: WallTime): Long = try {
        run.world.clock.resolve(date, time)
    } catch (e: IllegalArgumentException) {
        throw StepFailed(e.message ?: e.toString())
    }

    /** The selected date: that of the strip's first step, else that of the time under the needle, in the app's zone. */
    fun selectedDate(): LocalDate {
        val strip = run.find.oneOrNull(Target.Id(TestIds.TIME_TAPE_STRIP))?.state(SunshineSemantics.Steps)
        val ms = strip?.firstOrNull()?.startMs ?: needleMs()
        return Instant.ofEpochMilli(ms).atZone(run.world.clock.appZone()).toLocalDate()
    }

    /** A readable state of the one element [id]; fails when the element or the state is missing. */
    fun <T> state(id: String, key: androidx.compose.ui.semantics.SemanticsPropertyKey<T>): T {
        val node = run.find.one(Target.Id(id))
        return node.state(key) ?: throw StepFailed("`#$id` has no readable state `${key.name}` (STEPS.md 10.3)")
    }

    // --- the pure parts --------------------------------------------------------------------------

    /** A part of the screen that 6.12 leaves out, in px. */
    sealed interface Shape {
        fun covers(x: Float, y: Float): Boolean

        /** The box that holds the shape. */
        val bounds: Rect

        data class Box(val rect: Rect) : Shape {
            override fun covers(x: Float, y: Float): Boolean = x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom
            override val bounds: Rect get() = rect
        }

        /** The points within [radius] of the segment from [a] to [b]. */
        data class Segment(val a: Offset, val b: Offset, val radius: Float) : Shape {
            override fun covers(x: Float, y: Float): Boolean = distanceToSegment(Offset(x, y), a, b) <= radius
            override val bounds: Rect
                get() = Rect(min(a.x, b.x) - radius, min(a.y, b.y) - radius, max(a.x, b.x) + radius, max(a.y, b.y) + radius)
        }
    }

    /**
     * The counted pixels of one shot: those whose centre lies inside [box] and outside every shape
     * left out. Coordinates are the shot's px.
     */
    class Counted(shot: Bitmap, box: Rect) {
        val width = shot.width
        val height = shot.height
        private val pixels = IntArray(width * height).also { shot.getPixels(it, 0, width, 0, 0, width, height) }
        private val mask = BooleanArray(width * height)
        private val x0 = max(0, ceil(box.left - 0.5f).toInt())
        private val x1 = min(width - 1, floor(box.right - 0.5f).toInt())
        private val y0 = max(0, ceil(box.top - 0.5f).toInt())
        private val y1 = min(height - 1, floor(box.bottom - 0.5f).toInt())

        init {
            for (y in y0..y1) for (x in x0..x1) mask[y * width + x] = true
        }

        /** Leaves out the pixels whose centre [shape] covers. */
        fun leaveOut(shape: Shape) {
            val b = shape.bounds
            val ax = max(x0, ceil(b.left - 0.5f).toInt())
            val bx = min(x1, floor(b.right - 0.5f).toInt())
            val ay = max(y0, ceil(b.top - 0.5f).toInt())
            val by = min(y1, floor(b.bottom - 0.5f).toInt())
            for (y in ay..by) for (x in ax..bx) if (shape.covers(x + 0.5f, y + 0.5f)) mask[y * width + x] = false
        }

        /** Calls [visit] with each counted pixel's px and colour (0xRRGGBB), row by row. */
        fun forEach(visit: (x: Int, y: Int, colour: Int) -> Unit) {
            for (y in y0..y1) for (x in x0..x1) if (mask[y * width + x]) visit(x, y, pixels[y * width + x] and 0xFFFFFF)
        }

        /** Like [forEach], only within [region] (px) by the pixels' centres. */
        fun forEachIn(region: Rect, visit: (x: Int, y: Int, colour: Int) -> Unit) {
            val ax = max(x0, ceil(region.left - 0.5f).toInt())
            val bx = min(x1, floor(region.right - 0.5f).toInt())
            val ay = max(y0, ceil(region.top - 0.5f).toInt())
            val by = min(y1, floor(region.bottom - 0.5f).toInt())
            for (y in ay..by) for (x in ax..bx) if (mask[y * width + x]) visit(x, y, pixels[y * width + x] and 0xFFFFFF)
        }

        /** The colour (0xRRGGBB) of the shot's pixel at ([x], [y]), counted or not. */
        fun colourAt(x: Int, y: Int): Int = pixels[y * width + x] and 0xFFFFFF

        /** A pixel's place as messages name it: `(x, y) pt` from the screen's top left. */
        fun ptOf(x: Int, y: Int, density: Float): String = "(${fmt((x + 0.5) / density)}, ${fmt((y + 0.5) / density)}) pt"
    }

    /** The overlay's colours as 6.12 classes them, at an opacity in %. */
    class Palette(val opacityPercent: Int) {
        private val a = opacityPercent / 100.0
        val shade = blend(SHADE, a)
        val fog = blend(FOG, a)
        val hatch = blend(HATCH, a)

        /** The class of a colour, or null when it is of none. */
        fun classOf(c: Int): OverlayClass? = when {
            near(c, SUN, CHANNEL) -> OverlayClass.SUN
            near(c, shade, CHANNEL) -> OverlayClass.SHADE
            mixOf(c, fog, hatch, CHANNEL) -> OverlayClass.UNKNOWN
            else -> null
        }

        /** The colour that a class's pixels are compared with, as messages name it. */
        fun describe(cls: OverlayClass): String = when (cls) {
            OverlayClass.SUN -> "sun (${hex(SUN)})"

            OverlayClass.SHADE -> "shade (Shade over white at $opacityPercent %, ${hex(shade)})"

            OverlayClass.UNKNOWN ->
                "the unknown hatching (a mix of Fog and Hatch over white at $opacityPercent %, ${hex(fog)} and ${hex(hatch)})"
        }
    }

    /** The overlay's classes of 6.12. */
    enum class OverlayClass(val word: String) { SUN("sun"), SHADE("shade"), UNKNOWN("unknown") }

    /** The selected day's steps: their starts and states, and the day's window (CLOCK-3). */
    class Strip(val starts: List<Long>, val states: List<String>, val date: LocalDate, val dayStartMs: Long, val dayEndMs: Long) {
        /** The index of the step that holds [ms] (its start at or before, the next start or the day's end after), or null. */
        fun holding(ms: Long): Int? {
            if (starts.isEmpty() || ms < starts.first()) return null
            val i = starts.indexOfLast { it <= ms }
            val end = starts.getOrNull(i + 1) ?: dayEndMs
            return if (ms < end) i else null
        }

        companion object {
            fun of(starts: List<Long>, states: List<String>, zone: ZoneId): Strip {
                val date = Instant.ofEpochMilli(starts.first()).atZone(zone).toLocalDate()
                val start = date.atStartOfDay(zone).toInstant().toEpochMilli()
                val end = date.plusDays(1).atStartOfDay(zone).toInstant().toEpochMilli()
                return Strip(starts, states, date, start, end)
            }
        }
    }

    companion object {
        /** LOOK-1's colours (0xRRGGBB). */
        const val SUN = 0xFFFFFF
        const val SHADE = 0x3A6496
        const val FOG = 0xE1E6EB
        const val HATCH = 0x66717D

        /** ±8 per channel for a colour drawn through blending or antialiasing (STEPS.md 3.8, 6.12). */
        const val CHANNEL = 8

        /** The margin around a floating element for its shadow, in pt (a reading, GEN-6). */
        const val SHADOW_PT = 8f

        /** Half the sun line's stroke, at most, in pt (a reading, GEN-6: INFO-10 gives no width). */
        const val SUN_LINE_HALF_WIDTH_PT = 3f

        /** The floating elements of STEPS.md 6.11 that Android has. */
        val FLOATING = listOf(
            TestIds.COORDINATES_LABEL,
            TestIds.SETTINGS_BUTTON,
            TestIds.LOCATION_BUTTON,
            TestIds.ATTRIBUTION_BUTTON,
            TestIds.OVERLAY_TOGGLE,
            TestIds.OVERLAY_STATUS_CARD,
            TestIds.ATTRIBUTION,
            TestIds.FIRST_RUN_HINT,
            TestIds.DEBUG_BOX,
            TestIds.SUN_PANEL,
            TestIds.OFFLINE_NOTICE
            // `#slowed-notice` is the website's only (STEPS.md 10.2).
        )

        /** [c] (0xRRGGBB) drawn over white at opacity [a] (0 to 1): a·c + (1 − a)·255 per channel, rounded. */
        fun blend(c: Int, a: Double): Int {
            fun ch(v: Int) = (a * v + (1 - a) * 255).roundToInt().coerceIn(0, 255)
            return (ch(c shr 16 and 0xFF) shl 16) or (ch(c shr 8 and 0xFF) shl 8) or ch(c and 0xFF)
        }

        /** Whether [c] is within ±[tol] of [ref] in every channel. */
        fun near(c: Int, ref: Int, tol: Int): Boolean = abs((c shr 16 and 0xFF) - (ref shr 16 and 0xFF)) <= tol &&
            abs((c shr 8 and 0xFF) - (ref shr 8 and 0xFF)) <= tol &&
            abs((c and 0xFF) - (ref and 0xFF)) <= tol

        /**
         * Whether [c] is within ±[tol] per channel of some mix t·[a] + (1 − t)·[b], t from 0 to 1: in
         * each channel the t that fit form an interval, and the intervals meet.
         */
        fun mixOf(c: Int, a: Int, b: Int, tol: Int): Boolean {
            var lo = 0.0
            var hi = 1.0
            for (shift in intArrayOf(16, 8, 0)) {
                val p = (c shr shift and 0xFF).toDouble()
                val ca = (a shr shift and 0xFF).toDouble()
                val cb = (b shr shift and 0xFF).toDouble()
                val span = ca - cb
                if (span == 0.0) {
                    if (abs(p - cb) > tol) return false
                    continue
                }
                // |p − cb − t·span| ≤ tol
                val t1 = (p - cb - tol) / span
                val t2 = (p - cb + tol) / span
                lo = max(lo, min(t1, t2))
                hi = min(hi, max(t1, t2))
                if (lo > hi + 1e-12) return false
            }
            return true
        }

        /** The distance from [p] to the segment [a]–[b]. */
        fun distanceToSegment(p: Offset, a: Offset, b: Offset): Float {
            val vx = b.x - a.x
            val vy = b.y - a.y
            val len2 = vx * vx + vy * vy
            val t = if (len2 == 0f) 0f else (((p.x - a.x) * vx + (p.y - a.y) * vy) / len2).coerceIn(0f, 1f)
            return hypot(p.x - (a.x + t * vx), p.y - (a.y + t * vy))
        }

        /** The end of a line of [lengthPx] from [from] towards [azimuthDeg] (from north, clockwise; the screen's y grows down). */
        fun lineEnd(from: Offset, azimuthDeg: Double, lengthPx: Double): Offset {
            val r = azimuthDeg * PI / 180.0
            return Offset((from.x + sin(r) * lengthPx).toFloat(), (from.y - cos(r) * lengthPx).toFloat())
        }

        /** Metres on the ground per pt at latitude [latDeg] and map zoom [zoom] (EARTH-4, the R of EARTH-3). */
        fun metresPerPt(latDeg: Double, zoom: Double): Double =
            2 * PI * Distance.EARTH_RADIUS_M * cos(latDeg * PI / 180.0) / (512.0 * 2.0.pow(zoom))

        /** The tile zoom of map zoom [zoom] (EARTH-4): min(17, z + 1 rounded half up). */
        fun tileZoom(zoom: Double): Int = min(17, floor(zoom + 1 + 0.5).toInt())

        /** `#RRGGBB`. */
        fun hex(c: Int): String = "#%06X".format(java.util.Locale.ROOT, c and 0xFFFFFF)

        /** A number with at most two decimals, without trailing zeros. */
        fun fmt(v: Double): String = Gestures.fmt(v)
    }
}
