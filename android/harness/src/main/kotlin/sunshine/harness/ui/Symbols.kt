package sunshine.harness.ui

import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Paint
import androidx.compose.ui.graphics.asAndroidPath
import androidx.compose.ui.graphics.vector.PathParser
import java.util.Locale
import kotlin.math.max
import kotlin.math.min
import kotlin.math.sqrt
import sunshine.app.testhook.SunshineSemantics
import sunshine.harness.run.ScenarioRun
import sunshine.harness.run.StepFailed

/**
 * Icons (steps 139 and 233, LOOK-2): what an icon exposes (STEPS.md 4.6, 10.3: `symbol` and
 * `symbol-set`) and what it draws.
 *
 * **The names** of the set are those of Material Symbols Rounded (the resource
 * `material-symbols-rounded.names`). **The outlines** that the harness holds are those of the
 * resource `material-symbols-rounded.outlines`: the symbols that the app is expected to show, each
 * unfilled and filled, as the set's own vector images.
 *
 * **The pixel comparison**: the icon's node's box is read from the screen's shot; its background
 * and foreground are step 136's, read from the middle of the box (a square of [MIDDLE] of its
 * smaller side, so that the corners of a round button do not count), and each pixel's coverage is
 * its place between them. The harness draws the named symbol's outline (antialiased, black on
 * nothing) as a square of every size from a third of the box's smaller side (at least 12 pt) to
 * the whole of it, at every place in the box, and takes the place with the highest normalised
 * cross-correlation with the coverage, over the square only. The icon shows the symbol when that
 * correlation is at least [MIN_CORRELATION] and higher than that of every other symbol whose
 * outline the harness holds, each at its own best place near the same square: the shapes of
 * `my_location` and `location_searching` differ only in their middle dot, and the comparison tells
 * them apart.
 *
 * **Which colour is the ground.** Step 136 takes the colour of most of the middle's pixels as the
 * background. Where the node is the icon's own square and the symbol is dense, such as the
 * `settings` gear (its ink covers more than half of the middle of its 24 pt square), that colour is
 * the symbol's own, and the coverage comes out inverted: a correct gear then correlates negatively
 * with its outline. So both readings are compared, the coverage as step 136 reads it and the same
 * with the two colours swapped (each pixel's place counted from the other end), and the one in
 * which the named symbol correlates best is taken; the other symbols are compared in that same
 * reading.
 */
class Symbols(private val run: ScenarioRun) {
    /** What the pixel comparison found: the named symbol's best place and correlation, and the best other symbol. */
    data class Match(
        val name: String,
        val correlation: Double,
        val sizePx: Int,
        val x: Int,
        val y: Int,
        val runnerUp: String?,
        val runnerUpCorrelation: Double
    ) {
        val shows: Boolean get() = correlation >= MIN_CORRELATION && correlation > runnerUpCorrelation

        fun describe(): String = String.format(
            Locale.ROOT,
            "%s correlates %.2f at %d px%s",
            name,
            correlation,
            sizePx,
            if (runnerUp != null) String.format(Locale.ROOT, ", the closest other symbol, %s, %.2f", runnerUp, runnerUpCorrelation) else ""
        )
    }

    /** The nodes of [target] that expose `symbol` (the target first), shown. */
    fun exposing(target: Node): List<Node> =
        target.withDescendants().filter { it.has(SunshineSemantics.Symbol) && !A11y.hiddenWithAncestors(it) }

    /** Compares the pixels of [node]'s box with the outline of [name] (see the class). */
    fun match(node: Node, name: String, shot: Shot = Pixels(run).shot()): Match {
        if (name !in OUTLINES) throw StepFailed("the harness holds no outline of the symbol $name to compare $node's pixels with")
        val box = Pixels(run).onScreen(node.visiblePx, shot) ?: throw StepFailed("$node shows no pixel on the screen")
        val read = coverageOf(node, box, shot)
        val min = max(MIN_SIZE_PT * run.tree.density, min(box.width, box.height) / 3f).toInt()
        val sizes = min..min(box.width, box.height)
        if (sizes.isEmpty()) throw StepFailed("$node is too small for an icon: ${box.width} × ${box.height} px")
        val asRead = search(read, name, sizes, null)
        val swapped = swapped(read)
        val asSwapped = search(swapped, name, sizes, null)
        val (coverage, best) = if (asSwapped.c > asRead.c) swapped to asSwapped else read to asRead
        var runnerUp: String? = null
        var runnerUpC = -1.0
        for (other in OUTLINES.keys) {
            if (other == name) continue
            val near = (best.size * 0.85).toInt()..(best.size * 1.15).toInt()
            val c = search(coverage, other, near.first.coerceAtLeast(sizes.first)..near.last.coerceAtMost(sizes.last), best).c
            if (c > runnerUpC) {
                runnerUpC = c
                runnerUp = other
            }
        }
        return Match(name, best.c, best.size, box.left + best.x, box.top + best.y, runnerUp, runnerUpC)
    }

    /** Whether [node] draws anything: a foreground in step 136's sense. */
    fun drawsSomething(node: Node, shot: Shot): Boolean {
        val box = Pixels(run).onScreen(node.visiblePx, shot) ?: return false
        return Ink.read(shot.pixels(middle(box))).foreground != null
    }

    private fun coverageOf(node: Node, box: IntBox, shot: Shot): Fonts.Coverage {
        val ink = Ink.read(shot.pixels(middle(box)))
        val fg = ink.foreground ?: throw StepFailed("$node draws no icon: the middle of its box is all ${Colours.hex(ink.background)}")
        return Fonts.coverage(shot, box, ink.background, fg)
    }

    private class Place(val c: Double, val size: Int, val x: Int, val y: Int)

    /**
     * The best place of [name]'s outline (either fill) in [coverage]: over every size of [sizes]
     * and every place, first on a grid of 2 px and then at every pixel around the best of it;
     * near [around] when given (±[NEAR_PX] px).
     */
    private fun search(coverage: Fonts.Coverage, name: String, sizes: IntRange, around: Place?): Place {
        if (around != null) {
            val cx = around.x + around.size / 2
            val cy = around.y + around.size / 2
            return scan(coverage, name, sizes, 1) { s ->
                centred(cx, s, coverage.width, NEAR_PX) to centred(cy, s, coverage.height, NEAR_PX)
            }
        }
        val coarse =
            scan(coverage, name, sizes.first..sizes.last step 2, 2) { s -> (0..(coverage.width - s)) to (0..(coverage.height - s)) }
        val fine = (coarse.size - 2).coerceAtLeast(sizes.first)..(coarse.size + 2).coerceAtMost(sizes.last)
        val cx = coarse.x + coarse.size / 2
        val cy = coarse.y + coarse.size / 2
        val refined = scan(coverage, name, fine, 1) { s -> centred(cx, s, coverage.width, 3) to centred(cy, s, coverage.height, 3) }
        return if (refined.c >= coarse.c) refined else coarse
    }

    /** The places of a square of [s] px whose centre lies within [reach] px of [centre], inside [extent]. */
    private fun centred(centre: Int, s: Int, extent: Int, reach: Int): IntRange =
        (centre - s / 2 - reach).coerceAtLeast(0)..(centre - s / 2 + reach).coerceAtMost(extent - s)

    private fun scan(
        coverage: Fonts.Coverage,
        name: String,
        sizes: IntProgression,
        stride: Int,
        places: (Int) -> Pair<IntRange, IntRange>
    ): Place {
        var best = Place(-1.0, 0, 0, 0)
        for (s in sizes) {
            if (s < 1 || s > coverage.width || s > coverage.height) continue
            val (xs, ys) = places(s)
            for (fill in OUTLINES.getValue(name).values) {
                val t = template(fill, s)
                for (y in ys step stride) {
                    for (x in xs step stride) {
                        val c = correlation(coverage, t, s, x, y)
                        if (c > best.c) best = Place(c, s, x, y)
                    }
                }
            }
        }
        return best
    }

    companion object {
        const val SET = "Material Symbols Rounded"

        /** The correlation at which an icon shows a symbol. */
        const val MIN_CORRELATION = 0.8

        /** The smallest icon that the comparison looks for, in pt. */
        const val MIN_SIZE_PT = 12f

        /** The share of the box's smaller side from whose middle the icon's colours are read. */
        const val MIDDLE = 0.7f

        /** How far, in px each way, other symbols are looked for around the named one's place. */
        const val NEAR_PX = 3

        /** The names of the set's symbols. */
        val NAMES: Set<String> by lazy { lines("material-symbols-rounded.names").map { it.trim() }.toHashSet() }

        /** The outlines that the harness holds: name → fill (`fill0`, `fill1`) → SVG path data. */
        val OUTLINES: Map<String, Map<String, String>> by lazy {
            val out = sortedMapOf<String, MutableMap<String, String>>()
            for (line in lines("material-symbols-rounded.outlines")) {
                val parts = line.split(' ', limit = 3)
                require(parts.size == 3) { "an outline line has no path: $line" }
                out.getOrPut(parts[0]) { sortedMapOf() }[parts[1]] = parts[2]
            }
            out
        }

        private fun lines(resource: String): List<String> {
            val stream =
                Symbols::class.java.getResourceAsStream(resource)
                    ?: throw IllegalStateException("the harness's resource $resource is missing")
            return stream.bufferedReader(Charsets.UTF_8).readLines().filter { it.isNotBlank() && !it.startsWith("#") }
        }

        private val templates = HashMap<Pair<String, Int>, FloatArray>()

        /** The outline [d] drawn antialiased as a square of [size] px: its alpha per pixel, 0 to 1. */
        fun template(d: String, size: Int): FloatArray = synchronized(templates) {
            templates.getOrPut(d to size) {
                val bitmap = Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888)
                val canvas = Canvas(bitmap)
                canvas.scale(size / 960f, size / 960f)
                canvas.translate(0f, 960f)
                val paint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                    color = android.graphics.Color.BLACK
                    style = Paint.Style.FILL
                }
                canvas.drawPath(PathParser().parsePathString(d).toPath().asAndroidPath(), paint)
                val argb = IntArray(size * size)
                bitmap.getPixels(argb, 0, size, 0, 0, size, size)
                bitmap.recycle()
                FloatArray(size * size) { (argb[it] ushr 24) / 255f }
            }
        }

        /** [coverage] with its ground and its ink swapped: each pixel's place counted from the other end. */
        fun swapped(coverage: Fonts.Coverage): Fonts.Coverage =
            Fonts.Coverage(coverage.width, coverage.height, FloatArray(coverage.values.size) { 1f - coverage.values[it] })

        /** The middle square of [box] whose side is [MIDDLE] of its smaller side (at least 1 px). */
        fun middle(box: IntBox): IntBox {
            val side = max(1, (min(box.width, box.height) * MIDDLE).toInt())
            val l = box.left + (box.width - side) / 2
            val t = box.top + (box.height - side) / 2
            return IntBox(l, t, l + side, t + side)
        }

        /** The normalised cross-correlation of [t] (a square of [s] px) with [a] at (x, y); 0 when either is flat. */
        fun correlation(a: Fonts.Coverage, t: FloatArray, s: Int, x: Int, y: Int): Double {
            val n = s * s
            var sa = 0.0
            var st = 0.0
            var saa = 0.0
            var stt = 0.0
            var sat = 0.0
            for (j in 0 until s) {
                val row = (y + j) * a.width + x
                for (i in 0 until s) {
                    val av = a.values[row + i].toDouble()
                    val tv = t[j * s + i].toDouble()
                    sa += av
                    st += tv
                    saa += av * av
                    stt += tv * tv
                    sat += av * tv
                }
            }
            val cov = sat - sa * st / n
            val va = saa - sa * sa / n
            val vt = stt - st * st / n
            if (va <= 1e-9 || vt <= 1e-9) return 0.0
            return cov / sqrt(va * vt)
        }
    }
}
