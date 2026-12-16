package sunshine.harness.ui

import android.graphics.Bitmap
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Rect
import java.util.Locale
import kotlin.math.abs
import kotlin.math.floor
import kotlin.math.max
import kotlin.math.min
import kotlin.math.sqrt
import sunshine.app.testhook.SunshineSemantics
import sunshine.app.testhook.TestIds
import sunshine.harness.run.ScenarioRun
import sunshine.harness.run.StepFailed
import sunshine.harness.run.Target

/**
 * Pixel checks on the screen's shot (steps 135, 136, 230; design D6.2, web report R3): every
 * pixel is read from `Device.Screen.shot()`, the whole screen with every window, never from a
 * layer of the app. Colours are RGB ints (0xRRGGBB); the shot is opaque.
 *
 * A check that finds nothing of the expected kind drawn where its step looks fails; it never passes
 * on an empty area: an element without pixels other than its background has no foreground (step
 * 136), a square without pixels of the element drawn there has no hatching (step 230).
 */
class Pixels(private val run: ScenarioRun) {
    /** The screen as it is now. */
    fun shot(): Shot = Shot.of(run.device.screen.shot())

    /** The colour (0xRRGGBB) of the screen's pixel at (x, y) in px. */
    fun colourAt(xPx: Int, yPx: Int): Int {
        val shot = shot()
        if (!shot.contains(
                xPx,
                yPx
            )
        ) {
            throw StepFailed("the pixel at ($xPx, $yPx) px lies outside the screen of ${shot.width} × ${shot.height} px")
        }
        return shot.rgb(xPx, yPx)
    }

    /** The pixel that holds the point [p] on the screen in px: the one whose square contains it. */
    fun pixelOf(p: Offset): Pair<Int, Int> = floor(p.x).toInt() to floor(p.y).toInt()

    /**
     * The background and foreground of [node] (step 136) from its visible bounds on the screen,
     * as far as the screen shows them.
     */
    fun ink(node: Node, shot: Shot = shot()): Ink.Result {
        val box = onScreen(node.visiblePx, shot)
        if (box == null) throw StepFailed("$node shows no pixel on the screen (its visible bounds ${describePx(node.visiblePx)})")
        return Ink.read(shot.pixels(box))
    }

    /** The part of [r] (px) that lies on the shot, in whole pixels, or null when none does. */
    fun onScreen(r: Rect, shot: Shot): IntBox? {
        val l = max(0, floor(r.left + 0.5f).toInt())
        val t = max(0, floor(r.top + 0.5f).toInt())
        val right = min(shot.width, floor(r.right + 0.5f).toInt())
        val b = min(shot.height, floor(r.bottom + 0.5f).toInt())
        return if (right > l && b > t) IntBox(l, t, right, b) else null
    }

    private fun describePx(r: Rect): String {
        val d = run.tree.density
        return String.format(Locale.ROOT, "[%.1f, %.1f, %.1f, %.1f pt]", r.left / d, r.top / d, r.right / d, r.bottom / d)
    }

    // --- Step 230: the hatching ----------------------------------------------------------------------

    /**
     * The pixels that step 230 reads around [centre] (px): the square of [HATCH_SQUARE_PT] pt
     * centred on it, as far as it lies inside the element drawn there and on the screen.
     *
     * The element drawn there is the topmost element with a test id whose visible bounds hold the
     * point (the last in the tree's order, which is Compose's drawing order), the marks that 6.12
     * leaves out of the map and the tape's needle aside: the overlay, the tape's strip, a legend
     * swatch, the map where nothing lies over it, or whatever else is drawn there.
     * - A swatch counts less its rounded corners: the pixels outside the rounded rectangle whose
     *   corner radius is a quarter of the swatch's smaller side are left out (the radius is the
     *   app's; a quarter keeps every corner that LOOK-1's swatches can have out, and the middle in).
     * - The strip counts without the needle (`#time-tape-needle`) and 2 pt around it.
     * - On the map the pixels that STEPS.md 6.12 leaves out are left out (see [mapLeftOut]).
     */
    fun hatchArea(centre: Offset, shot: Shot): HatchArea {
        val d = run.tree.density
        val half = HATCH_SQUARE_PT / 2 * d
        val square = Rect(centre.x - half, centre.y - half, centre.x + half, centre.y + half)
        val element = elementAt(centre) ?: throw StepFailed("no element is drawn at ${pt(centre)}: there is no hatching to read")
        val elementBox = element.visiblePx
        val box = onScreen(square.intersect(elementBox), shot)
            ?: throw StepFailed("the square around ${pt(centre)} holds no pixel of $element")
        val leftOut: (Float, Float) -> Boolean = when (element.id) {
            TestIds.LEGEND_UNKNOWN_SWATCH, TestIds.LEGEND_SHADE_SWATCH -> { x, y -> !insideRounded(x, y, elementBox) }

            TestIds.TIME_TAPE_STRIP -> {
                val needles = run.tree.byId(TestIds.TIME_TAPE_NEEDLE).filter { !A11y.hiddenWithAncestors(it) }.map {
                    grow(
                        it.visiblePx,
                        2 * d
                    )
                }
                ({ x, y -> needles.any { it.contains(Offset(x, y)) } })
            }

            TestIds.MAP, TestIds.OVERLAY_LAYER -> mapLeftOut()

            else -> { _, _ -> false }
        }
        val pixels = ArrayList<Px>()
        for (y in box.top until box.bottom) {
            for (x in box.left until box.right) {
                if (leftOut(x + 0.5f, y + 0.5f)) continue
                pixels += Px(x, y, shot.rgb(x, y))
            }
        }
        return HatchArea(element, pixels)
    }

    /** The pixels of [HatchArea.pixels] and the element they belong to. */
    class HatchArea(val element: Node, val pixels: List<Px>)

    /** The element drawn at [p] for step 230 (see [hatchArea]). */
    private fun elementAt(p: Offset): Node? = run.tree.nodes().lastOrNull {
        it.id != null && it.id !in MARKS && !A11y.hiddenWithAncestors(it) && it.visiblePx.contains(p)
    }

    /**
     * The pixels of the map that STEPS.md 6.12 leaves out: within 2 pt of the crosshair, the sun
     * line (the segment from the crosshair's centre along its exposed azimuth and length, 2 pt
     * plus [LINE_HALF_WIDTH_PT] around it; its bounds when it exposes neither), the sun symbol, the
     * position dot or its accuracy circle (a disc of its bounds' radius), and under a shown
     * floating element (STEPS.md 6.11's list, by visible bounds).
     */
    fun mapLeftOut(): (Float, Float) -> Boolean {
        val d = run.tree.density
        val boxes = ArrayList<Rect>()
        val discs = ArrayList<Pair<Offset, Float>>()
        val segments = ArrayList<Pair<Offset, Offset>>()
        fun shown(id: String) = run.tree.byId(id).filter { !A11y.hiddenWithAncestors(it) }
        for (n in shown(TestIds.CROSSHAIR) + shown(TestIds.SUN_SYMBOL) + shown(TestIds.POSITION_DOT)) boxes += grow(n.visiblePx, 2 * d)
        for (n in shown(TestIds.POSITION_ACCURACY)) {
            val b = n.boundsPx
            discs += b.center to (max(b.width, b.height) / 2 + 2 * d)
        }
        val crosshair = run.tree.byId(TestIds.MAP).firstOrNull()?.boundsPx?.center
        for (n in shown(TestIds.SUN_LINE)) {
            val azimuth = n.state(SunshineSemantics.Azimuth)
            val length = n.state(SunshineSemantics.Length)
            if (azimuth != null && length != null && crosshair != null) {
                val a = Math.toRadians(azimuth)
                val end = crosshair + Offset((sin(a) * length * d).toFloat(), (-cos(a) * length * d).toFloat())
                segments += crosshair to end
            } else {
                boxes += grow(n.visiblePx, 2 * d)
            }
        }
        for (id in Boxes.FLOATING) for (n in shown(id)) boxes += n.visiblePx
        val lineReach = (2 + LINE_HALF_WIDTH_PT) * d
        return { x, y ->
            val p = Offset(x, y)
            boxes.any { it.contains(p) } || discs.any { (c, r) -> (p - c).getDistance() <= r } ||
                segments.any { (a, b) -> distanceToSegment(p, a, b) <= lineReach }
        }
    }

    private fun sin(a: Double) = kotlin.math.sin(a)

    private fun cos(a: Double) = kotlin.math.cos(a)

    private fun pt(p: Offset): String {
        val d = run.tree.density
        return String.format(Locale.ROOT, "(%.1f, %.1f) pt", p.x / d, p.y / d)
    }

    companion object {
        /** Step 230's square: 16 × 16 pt. */
        const val HATCH_SQUARE_PT = 16f

        /** Half the width of the sun line that the map's exclusions allow for (its stroke is the app's). */
        const val LINE_HALF_WIDTH_PT = 3f

        /** The marks that step 230 looks through: those that 6.12 leaves out of the map, and the tape's needle. */
        val MARKS = setOf(
            TestIds.CROSSHAIR,
            TestIds.SUN_LINE,
            TestIds.SUN_SYMBOL,
            TestIds.POSITION_DOT,
            TestIds.POSITION_ACCURACY,
            TestIds.TIME_TAPE_NEEDLE
        )

        fun grow(r: Rect, by: Float) = Rect(r.left - by, r.top - by, r.right + by, r.bottom + by)

        /** Whether (x, y) lies inside [r] with its corners rounded by a quarter of its smaller side. */
        fun insideRounded(x: Float, y: Float, r: Rect): Boolean {
            if (!r.contains(Offset(x, y))) return false
            val radius = min(r.width, r.height) / 4f
            val cx = x.coerceIn(r.left + radius, r.right - radius)
            val cy = y.coerceIn(r.top + radius, r.bottom - radius)
            val dx = x - cx
            val dy = y - cy
            return dx * dx + dy * dy <= radius * radius
        }

        fun distanceToSegment(p: Offset, a: Offset, b: Offset): Float {
            val ab = b - a
            val len2 = ab.x * ab.x + ab.y * ab.y
            if (len2 == 0f) return (p - a).getDistance()
            val t = (((p.x - a.x) * ab.x + (p.y - a.y) * ab.y) / len2).coerceIn(0f, 1f)
            return (p - (a + ab * t)).getDistance()
        }
    }
}

/** A box of whole pixels: left and top included, right and bottom excluded. */
data class IntBox(val left: Int, val top: Int, val right: Int, val bottom: Int) {
    val width: Int get() = right - left
    val height: Int get() = bottom - top
}

/** One pixel of a shot. */
data class Px(val x: Int, val y: Int, val rgb: Int)

/** The screen's pixels as RGB (0xRRGGBB), row by row. */
class Shot(val width: Int, val height: Int, private val argb: IntArray) {
    fun contains(x: Int, y: Int): Boolean = x in 0 until width && y in 0 until height

    fun rgb(x: Int, y: Int): Int = argb[y * width + x] and 0xFFFFFF

    /** The pixels of [box], row by row. */
    fun pixels(box: IntBox): IntArray {
        val out = IntArray(box.width * box.height)
        var i = 0
        for (y in box.top until box.bottom) for (x in box.left until box.right) out[i++] = rgb(x, y)
        return out
    }

    companion object {
        fun of(bitmap: Bitmap): Shot {
            val pixels = IntArray(bitmap.width * bitmap.height)
            bitmap.getPixels(pixels, 0, bitmap.width, 0, 0, bitmap.width, bitmap.height)
            return Shot(bitmap.width, bitmap.height, pixels)
        }
    }
}

/** Colours as RGB ints (0xRRGGBB). */
object Colours {
    fun r(c: Int) = c shr 16 and 0xFF

    fun g(c: Int) = c shr 8 and 0xFF

    fun b(c: Int) = c and 0xFF

    fun channel(c: Int, i: Int): Int = c shr (16 - 8 * i) and 0xFF

    fun of(r: Int, g: Int, b: Int): Int = (r.coerceIn(0, 255) shl 16) or (g.coerceIn(0, 255) shl 8) or b.coerceIn(0, 255)

    /** The largest difference of one channel. */
    fun maxDiff(a: Int, b: Int): Int = max(abs(r(a) - r(b)), max(abs(g(a) - g(b)), abs(b(a) - b(b))))

    /** The distance in RGB space. */
    fun distance(a: Int, b: Int): Double {
        val dr = (r(a) - r(b)).toDouble()
        val dg = (g(a) - g(b)).toDouble()
        val db = (b(a) - b(b)).toDouble()
        return sqrt(dr * dr + dg * dg + db * db)
    }

    /** `#RRGGBB`. */
    fun hex(c: Int): String = String.format(Locale.ROOT, "#%06X", c and 0xFFFFFF)

    /** Whether [actual] is within [tolerance] of [expected] in every channel. */
    fun within(actual: Int, expected: Int, tolerance: Int): Boolean = maxDiff(actual, expected) <= tolerance

    /** The colour of [over] drawn at [alpha] (0 to 1) over [under]. */
    fun blend(over: Int, under: Int, alpha: Double): Int = of(
        Math.round(r(under) + (r(over) - r(under)) * alpha).toInt(),
        Math.round(g(under) + (g(over) - g(under)) * alpha).toInt(),
        Math.round(b(under) + (b(over) - b(under)) * alpha).toInt()
    )
}

/**
 * Step 136's background and foreground of an element's pixels, exactly as its row says:
 *
 * - **Background**: the colour of most of the pixels (the most common colour; among equally common
 *   ones the smallest value, so that the result never depends on the order of the pixels).
 * - **The other pixels**: those more than 8 from the background in some channel. None: the
 *   element has no foreground.
 * - **The seed**: the most common colour among the other pixels whose RGB distance from the
 *   background is at least 0.97 of the largest.
 * - **The blends**: the other pixels that in every channel, counted from the background towards
 *   the seed (upwards where the two are equal), lie from 2 short of the background to 8 beyond
 *   the seed. Others, such as those of an edge in another colour, are left out.
 * - **Foreground**: in each channel the value of the blends that lies farthest from the
 *   background's.
 */
object Ink {
    data class Result(val background: Int, val foreground: Int?, val pixels: Int, val others: Int)

    fun read(pixels: IntArray): Result {
        require(pixels.isNotEmpty()) { "no pixels" }
        val background = mode(pixels.asList())
        val others = pixels.filter { Colours.maxDiff(it, background) > 8 }
        if (others.isEmpty()) return Result(background, null, pixels.size, 0)
        val largest = others.maxOf { Colours.distance(it, background) }
        val seed = mode(others.filter { Colours.distance(it, background) >= 0.97 * largest })
        val dir = IntArray(3) { if (Colours.channel(seed, it) >= Colours.channel(background, it)) 1 else -1 }
        val reach = IntArray(3) { abs(Colours.channel(seed, it) - Colours.channel(background, it)) + 8 }
        val far = IntArray(3) { Int.MIN_VALUE }
        for (p in others) {
            var blend = true
            for (i in 0..2) {
                val t = (Colours.channel(p, i) - Colours.channel(background, i)) * dir[i]
                if (t < -2 || t > reach[i]) {
                    blend = false
                    break
                }
            }
            if (!blend) continue
            for (i in 0..2) far[i] = max(far[i], (Colours.channel(p, i) - Colours.channel(background, i)) * dir[i])
        }
        // The seed is itself a blend, so every channel has a value.
        val fg = Colours.of(
            Colours.r(background) + dir[0] * far[0],
            Colours.g(background) + dir[1] * far[1],
            Colours.b(background) + dir[2] * far[2]
        )
        return Result(background, fg, pixels.size, others.size)
    }

    /** The most common colour; among equally common ones the smallest value. */
    fun mode(colours: Collection<Int>): Int {
        val counts = HashMap<Int, Int>()
        for (c in colours) counts[c] = (counts[c] ?: 0) + 1
        return counts.entries.maxWith(compareBy<Map.Entry<Int, Int>> { it.value }.thenByDescending { it.key }).key
    }
}

/**
 * Step 230's reading of a hatching (LOOK-3): every counted pixel is a mix of the stripes' colour
 * and the ground's within ±8 per channel; a stripe pixel is nearer the stripes' colour, a ground
 * pixel nearer the ground's; the stripe pixels form diagonal stripes, neither level nor upright,
 * with at least one stripe and one gap.
 *
 * "Form diagonal stripes" is measured as the coherence of the two classes along a direction:
 * for each direction of the stripes from 0° to 179° (1° apart) the pixels are put into bins 1 px
 * wide across that direction, and the coherence is the share of pixels that agree with their
 * bin's majority. Stripes have a direction in which nearly every bin is of one class:
 * [MIN_COHERENCE] or more is required at the best direction, which must lie more than
 * [MIN_TILT_DEG] from level and from upright. A checkerboard, a noise or a blotch has no such
 * direction; level or upright stripes have it at 0° or 90°.
 */
object Hatching {
    const val MIX_TOLERANCE = 8
    const val MIN_COHERENCE = 0.9
    const val MIN_TILT_DEG = 10

    /** The reading: the direction of the stripes in degrees (0 level, 90 upright, counterclockwise on the screen), its coherence, and the counts. */
    data class Reading(val angleDeg: Int, val coherence: Double, val stripePixels: Int, val groundPixels: Int, val period: Double?)

    /** Why [pixels] are not a hatching of [stripes] on [ground], or null with the reading when they are. */
    fun check(pixels: List<Px>, stripes: Int, ground: Int, tolerance: Int?, density: Float): Pair<String?, Reading?> {
        if (pixels.isEmpty()) return "no pixel of the element is counted there" to null
        val stripe = BooleanArray(pixels.size)
        for ((i, p) in pixels.withIndex()) {
            val mix = mixDistance(p.rgb, stripes, ground)
            if (mix > MIX_TOLERANCE) {
                return "the pixel at ${at(
                    p,
                    density
                )} is ${Colours.hex(p.rgb)}, no mix of ${Colours.hex(stripes)} and ${Colours.hex(ground)} " +
                    "within ±$MIX_TOLERANCE per channel (${pixels.size} pixels counted)" to null
            }
            stripe[i] = Colours.distance(p.rgb, stripes) < Colours.distance(p.rgb, ground)
            if (stripe[i] && tolerance != null && !Colours.within(p.rgb, stripes, tolerance)) {
                return "the stripe pixel at ${at(
                    p,
                    density
                )} is ${Colours.hex(p.rgb)}, not within ±$tolerance per channel of ${Colours.hex(stripes)}" to
                    null
            }
        }
        val stripeCount = stripe.count { it }
        val groundCount = pixels.size - stripeCount
        if (stripeCount == 0) return "all ${pixels.size} pixels are ground (${Colours.hex(ground)}): no stripe is drawn" to null
        if (groundCount ==
            0
        ) {
            return "all ${pixels.size} pixels are stripes (${Colours.hex(stripes)}): there is no gap between stripes" to null
        }
        var best = -1
        var bestCoherence = -1.0
        for (deg in 0 until 180) {
            val c = coherence(pixels, stripe, deg)
            if (c > bestCoherence + 1e-9) {
                bestCoherence = c
                best = deg
            }
        }
        val reading = Reading(best, bestCoherence, stripeCount, groundCount, period(pixels, stripe, best, density))
        if (bestCoherence < MIN_COHERENCE) {
            return "the stripe pixels (${Colours.hex(stripes)}) form no stripes: in no direction do more than " +
                "${percent(bestCoherence)} of the pixels agree along it (best at $best°), and stripes need ${percent(MIN_COHERENCE)}" to
                reading
        }
        val tilt = min(best % 90, 90 - best % 90)
        if (tilt <= MIN_TILT_DEG) {
            val kind = if (best % 180 < 45 || best % 180 > 135) "level" else "upright"
            return "the stripes are $kind (at $best°), not diagonal" to reading
        }
        return null to reading
    }

    /** The largest channel difference between [p] and the nearest mix of [a] and [b] (Chebyshev distance to the segment). */
    fun mixDistance(p: Int, a: Int, b: Int): Int {
        var best = Int.MAX_VALUE
        for (k in 0..STEPS) {
            val t = k.toDouble() / STEPS
            val m = Colours.of(
                Math.round(Colours.r(b) + (Colours.r(a) - Colours.r(b)) * t).toInt(),
                Math.round(Colours.g(b) + (Colours.g(a) - Colours.g(b)) * t).toInt(),
                Math.round(Colours.b(b) + (Colours.b(a) - Colours.b(b)) * t).toInt()
            )
            best = min(best, Colours.maxDiff(p, m))
            if (best == 0) break
        }
        return best
    }

    private const val STEPS = 255

    /** The share of pixels that agree with the majority of their bin across the direction [deg]. */
    fun coherence(pixels: List<Px>, stripe: BooleanArray, deg: Int): Double {
        val a = Math.toRadians(deg.toDouble())
        // The direction of the stripes (dx, dy) on the screen, y down; the bins run across it.
        val nx = kotlin.math.sin(a)
        val ny = kotlin.math.cos(a)
        val bins = HashMap<Int, IntArray>()
        for ((i, p) in pixels.withIndex()) {
            val proj = (p.x + 0.5) * nx + (p.y + 0.5) * ny
            val bin = floor(proj).toInt()
            val counts = bins.getOrPut(bin) { IntArray(2) }
            counts[if (stripe[i]) 1 else 0]++
        }
        var agree = 0
        for (c in bins.values) agree += max(c[0], c[1])
        return agree.toDouble() / pixels.size
    }

    /** The stripes' period in pt across the direction [deg]: the span of the bins over the number of stripe runs. */
    private fun period(pixels: List<Px>, stripe: BooleanArray, deg: Int, density: Float): Double? {
        val a = Math.toRadians(deg.toDouble())
        val nx = kotlin.math.sin(a)
        val ny = kotlin.math.cos(a)
        val bins = java.util.TreeMap<Int, IntArray>()
        for ((i, p) in pixels.withIndex()) {
            val bin = floor((p.x + 0.5) * nx + (p.y + 0.5) * ny).toInt()
            bins.getOrPut(bin) { IntArray(2) }[if (stripe[i]) 1 else 0]++
        }
        var runs = 0
        var last: Boolean? = null
        for (c in bins.values) {
            val s = c[1] > c[0]
            if (s && last != true) runs++
            last = s
        }
        if (runs < 2) return null
        return (bins.lastKey() - bins.firstKey()).toDouble() / runs / density
    }

    private fun percent(v: Double) = String.format(Locale.ROOT, "%.0f %%", v * 100)

    private fun at(p: Px, density: Float) = String.format(Locale.ROOT, "(%.1f, %.1f) pt", (p.x + 0.5) / density, (p.y + 0.5) / density)
}
