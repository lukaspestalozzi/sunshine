package sunshine.harness.ui

import android.content.Context
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Canvas
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.asAndroidBitmap
import androidx.compose.ui.graphics.drawscope.CanvasDrawScope
import androidx.compose.ui.layout.positionInRoot
import androidx.compose.ui.semantics.SemanticsActions
import androidx.compose.ui.semantics.SemanticsProperties
import androidx.compose.ui.semantics.getOrNull
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.TextLayoutResult
import androidx.compose.ui.text.TextMeasurer
import androidx.compose.ui.text.drawText
import androidx.compose.ui.text.font.Font
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontStyle
import androidx.compose.ui.text.font.FontVariation
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.font.createFontFamilyResolver
import androidx.compose.ui.unit.LayoutDirection
import java.io.File
import java.util.Locale
import kotlin.math.abs
import kotlin.math.max
import kotlin.math.min
import sunshine.harness.run.ScenarioRun
import sunshine.harness.run.StepFailed
import sunshine.harness.stub.StubApp
import sunshine.harness.stub.StubLayout

/**
 * Typefaces (steps 138 and 232, LOOK-2).
 *
 * **The bundled fonts** are the font files that the app ships: every resource of the type `font`
 * of the app (`sunshine.app.R.font`, `com.sunshine.app.R.font`) that is a font file (XML font
 * families are left out: they name files that are themselves resources), and every file under the
 * app's assets folder `fonts/`. A file belongs to a family when its name table names it so
 * (name IDs 1, 16 or 21; [FontFile.families]), letter case aside. In the self-test the stub ships
 * the files of [StubLayout.FONTS] instead.
 *
 * **Step 138** reads each text of the target (the target and its descendants that have text and a
 * text layout): its size is the layout's font size, and the size of every span that sets one, in
 * pt; its typeface is compared on the screen. The harness lays the same text out again with
 * Compose's own text measurer in the bundled files of the named family, with the same style
 * (the family taken from the style and every span), constraints, density, lines and overflow,
 * draws it in black on nothing, and compares that ink with the ink on the screen's shot over the
 * text's layout box: there each pixel's coverage is its place between the background and the
 * foreground that step 136 reads. The two inks agree when the weighted overlap
 * Σ min / Σ max of the coverages, at the best shift of up to [SHIFT_PX] px, is at least
 * [MIN_MATCH]; the same letters in another typeface differ in their shapes and advances. A text
 * that lies partly outside the visible part of its scrolling element or of the window (step 100:
 * it is still shown; step 132 lets a scrolling element hide part of a text) is compared over its
 * visible part only, on the screen and in the rendering alike: what is not drawn cannot be
 * compared, and counting the rendering's ink there would fail a text for where it lies, not for
 * its typeface.
 *
 * **Step 232** reads the cmaps of the family's bundled files: every code point of the text must be
 * mapped to a glyph by one of them.
 */
class Fonts(private val run: ScenarioRun) {
    /** A font file that the app ships: its name, its tables, and how Compose loads it. */
    class Bundled(val name: String, val file: FontFile, private val load: (FontWeight, FontStyle, FontVariation.Settings) -> Font) {
        fun font(weight: FontWeight, style: FontStyle, settings: FontVariation.Settings = FontVariation.Settings()) =
            load(weight, style, settings)
    }

    /** The bundled font files (see the class). */
    fun bundled(): List<Bundled> {
        if (StubApp.current != null) return StubLayout.FONTS.map { fromFile(StubLayout.fontFile(it)) }
        val context = run.device.process.app
        return fromResources(context) + fromAssets(context)
    }

    /** The bundled files of [family], letter case aside. */
    fun family(family: String): List<Bundled> {
        val wanted = family.trim().lowercase(Locale.ROOT)
        return bundled().filter { b -> b.file.families.any { it.trim().lowercase(Locale.ROOT) == wanted } }
    }

    private fun shippedFamilies(): String {
        val all = bundled()
        if (all.isEmpty()) return "the app ships no font file (no resource of the type font, nothing under the assets folder fonts/)"
        return "the app ships " + all.joinToString(", ") { "${it.name} (${it.file.families.joinToString(" / ")})" }
    }

    // --- Step 232 ----------------------------------------------------------------------------------

    /** Step 232: every character of [text] has a glyph in a bundled file of [family]. */
    fun checkGlyphs(family: String, text: String) {
        val files = family(family)
        if (files.isEmpty()) throw StepFailed("no bundled font file is of the family \"$family\": ${shippedFamilies()}")
        val missing = text.codePoints().toArray().distinct().filter { cp -> files.none { it.file.hasGlyph(cp) } }
        if (missing.isNotEmpty()) {
            val list = missing.joinToString(", ") { String.format(Locale.ROOT, "U+%04X '%s'", it, String(Character.toChars(it))) }
            throw StepFailed("the bundled files of \"$family\" (${files.joinToString(", ") { it.name }}) have no glyph for $list")
        }
    }

    // --- Step 138 ----------------------------------------------------------------------------------

    /** What step 138 read of one text. */
    data class Reading(val node: Node, val sizePt: Float, val match: Double)

    /** Step 138: every text of [target] is set in [family], at least [minPt] pt when given (±0.5 pt). */
    fun checkTypeface(target: Node, family: String, minPt: Double?): List<Reading> {
        val texts = target.withDescendants().filter { textLayoutOf(it) != null && !A11y.hiddenWithAncestors(it) }
        if (texts.isEmpty()) throw StepFailed("$target shows no text (no node of it has a text layout)")
        val files = family(family)
        if (files.isEmpty()) throw StepFailed("no bundled font file is of the family \"$family\": ${shippedFamilies()}")
        val shot = Pixels(run).shot()
        val out = ArrayList<Reading>()
        for (node in texts) {
            val layout = textLayoutOf(node) ?: continue
            val size = smallestSizePt(layout)
            if (minPt != null && size < minPt - Boxes.EPS) {
                throw StepFailed(
                    String.format(
                        Locale.ROOT,
                        "the text \"%s\" of %s is set at %.1f pt, less than %s pt",
                        short(layout),
                        target,
                        size,
                        Boxes.pt(minPt.toFloat())
                    )
                )
            }
            val match = match(node, layout, files, shot)
            if (match < MIN_MATCH) {
                throw StepFailed(
                    String.format(
                        Locale.ROOT,
                        "the text \"%s\" of %s is not drawn in \"%s\": its glyphs on the screen and the same text laid out in %s agree to %.0f %%, and %.0f %% is needed",
                        short(layout),
                        target,
                        family,
                        files.joinToString(", ") { it.name },
                        match * 100,
                        MIN_MATCH * 100
                    )
                )
            }
            out += Reading(node, size, match)
        }
        return out
    }

    /** The node's own text layout, read on the main thread; null when it has none. */
    fun textLayoutOf(node: Node): TextLayoutResult? {
        if (!node.has(SemanticsProperties.Text) && !node.has(SemanticsProperties.EditableText)) return null
        val action = node.sn.config.getOrNull(SemanticsActions.GetTextLayoutResult)?.action ?: return null
        return run.device.main.run {
            val results = ArrayList<TextLayoutResult>()
            if (action(results)) results.firstOrNull() else null
        }
    }

    /** The smallest font size of [layout] in pt: its style's, and that of every span that sets one. */
    fun smallestSizePt(layout: TextLayoutResult): Float {
        val input = layout.layoutInput
        val sizes = ArrayList<Float>()
        with(input.density) {
            if (input.style.fontSize.isSpecified()) sizes += input.style.fontSize.toPx()
            for (span in input.text.spanStyles) if (span.item.fontSize.isSpecified()) sizes += span.item.fontSize.toPx()
        }
        if (sizes.isEmpty()) throw StepFailed("the text \"${short(layout)}\" has no font size")
        return sizes.min() / run.tree.density
    }

    private fun androidx.compose.ui.unit.TextUnit.isSpecified() = this != androidx.compose.ui.unit.TextUnit.Unspecified

    /** The overlap of the text's ink on the screen with the same text laid out in [files]. */
    private fun match(node: Node, layout: TextLayoutResult, files: List<Bundled>, shot: Shot): Double {
        val origin = textOrigin(node)
        val w = layout.size.width
        val h = layout.size.height
        val laidOut = androidx.compose.ui.geometry.Rect(origin.x, origin.y, origin.x + w, origin.y + h)
        val visible = laidOut.intersect(node.visiblePx)
        // Partly scrolled out or outside the window: only the visible part is compared (see the class).
        val partly = visible.width < laidOut.width - 0.5f || visible.height < laidOut.height - 0.5f
        val box = Pixels(run).onScreen(if (partly) visible else laidOut, shot)
            ?: throw StepFailed("the text \"${short(layout)}\" shows no pixel on the screen")
        val ink = Ink.read(shot.pixels(box))
        val fg =
            ink.foreground
                ?: throw StepFailed(
                    "the text \"${short(layout)}\" draws nothing on the screen: its box is all ${Colours.hex(ink.background)}"
                )
        val actual = coverage(shot, box, ink.background, fg)
        val expected = render(layout, files)
        // The rendering's pixel (0, 0) lies at the layout's origin.
        val ox = Math.round(origin.x)
        val oy = Math.round(origin.y)
        var best = 0.0
        for (dy in -SHIFT_PX..SHIFT_PX) {
            for (dx in -SHIFT_PX..SHIFT_PX) {
                best = max(best, overlap(actual, box, expected, ox + dx, oy + dy, within = partly))
            }
        }
        return best
    }

    /**
     * Where [node]'s text layout begins on the screen, in px. The element's box can hold more than
     * its text, such as a padding set after its test id: the text is laid out at the position of
     * the element's own layout, inside every modifier of it (Compose's text sits at that layout's
     * (0, 0)).
     */
    private fun textOrigin(node: Node): Offset {
        val box = node.boundsPx.topLeft
        return run.device.main.run {
            val inner = node.sn.layoutInfo.coordinates
            if (!inner.isAttached) box else box + (inner.positionInRoot() - node.sn.positionInRoot)
        }
    }

    /** The text laid out and drawn again in [files], black on nothing: its alpha per pixel, 0 to 1. */
    private fun render(layout: TextLayoutResult, files: List<Bundled>): Coverage = run.device.main.run {
        val input = layout.layoutInput
        val family = FontFamily(fonts(files))
        val text = AnnotatedString(
            input.text.text,
            input.text.spanStyles.map {
                AnnotatedString.Range(it.item.copy(fontFamily = null, color = Color.Unspecified), it.start, it.end)
            },
            input.text.paragraphStyles
        )
        val measurer = TextMeasurer(createFontFamilyResolver(run.device.process.app), input.density, input.layoutDirection, 0)
        val result = measurer.measure(
            text = text,
            style = input.style.copy(fontFamily = family, color = Color.Black),
            overflow = input.overflow,
            softWrap = input.softWrap,
            maxLines = input.maxLines,
            constraints = input.constraints,
            layoutDirection = input.layoutDirection,
            density = input.density,
            skipCache = true
        )
        val w = max(1, result.size.width)
        val h = max(1, result.size.height)
        val image = ImageBitmap(w, h)
        CanvasDrawScope().draw(input.density, LayoutDirection.Ltr, Canvas(image), Size(w.toFloat(), h.toFloat())) {
            drawText(result, color = Color.Black)
        }
        val bitmap = image.asAndroidBitmap()
        val argb = IntArray(w * h)
        bitmap.getPixels(argb, 0, w, 0, 0, w, h)
        Coverage(w, h, FloatArray(w * h) { (argb[it] ushr 24) / 255f })
    }

    /** Compose fonts of [files]: each at its own weight and style; a variable file at every weight of its axis. */
    private fun fonts(files: List<Bundled>): List<Font> = files.flatMap { b ->
        val style = if (b.file.italic) FontStyle.Italic else FontStyle.Normal
        val axis = b.file.weightAxis
        if (axis == null) {
            listOf(b.font(FontWeight(b.file.weight.coerceIn(1, 1000)), style))
        } else {
            (100..900 step 100).filter { it.toFloat() in axis }.map { w ->
                b.font(FontWeight(w), style, FontVariation.Settings(FontVariation.weight(w)))
            }
        }
    }

    private fun short(layout: TextLayoutResult): String {
        val t = layout.layoutInput.text.text.replace('\n', ' ')
        return if (t.length > 40) t.take(39) + "…" else t
    }

    /** Coverages 0 to 1, row by row. */
    class Coverage(val width: Int, val height: Int, val values: FloatArray) {
        fun at(x: Int, y: Int): Float = if (x in 0 until width && y in 0 until height) values[y * width + x] else 0f
    }

    companion object {
        /** The overlap of the inks at which a text counts as set in the named typeface. */
        const val MIN_MATCH = 0.8

        /** The largest shift, in px each way, at which the inks are compared. */
        const val SHIFT_PX = 2

        /** Each pixel of [box]'s coverage: its place from [background] (0) to [foreground] (1). */
        fun coverage(shot: Shot, box: IntBox, background: Int, foreground: Int): Coverage {
            val d = IntArray(3) { Colours.channel(foreground, it) - Colours.channel(background, it) }
            val len2 = (d[0] * d[0] + d[1] * d[1] + d[2] * d[2]).toFloat()
            val values = FloatArray(box.width * box.height)
            var i = 0
            for (y in box.top until box.bottom) {
                for (x in box.left until box.right) {
                    val p = shot.rgb(x, y)
                    var dot = 0f
                    for (c in 0..2) dot += (Colours.channel(p, c) - Colours.channel(background, c)) * d[c]
                    values[i++] = (dot / len2).coerceIn(0f, 1f)
                }
            }
            return Coverage(box.width, box.height, values)
        }

        /**
         * Σ min / Σ max of two coverages: [actual] over the screen's [box], [expected] with its
         * pixel (0, 0) at the screen's (ox, oy); pixels outside either count as 0. 0 when neither
         * has ink. [within]: only the pixels of [box] count (the visible part of a text).
         */
        fun overlap(actual: Coverage, box: IntBox, expected: Coverage, ox: Int, oy: Int, within: Boolean = false): Double {
            val left = if (within) box.left else min(box.left, ox)
            val top = if (within) box.top else min(box.top, oy)
            val right = if (within) box.right else max(box.right, ox + expected.width)
            val bottom = if (within) box.bottom else max(box.bottom, oy + expected.height)
            var lo = 0.0
            var hi = 0.0
            for (y in top until bottom) {
                for (x in left until right) {
                    val a = actual.at(x - box.left, y - box.top)
                    val b = expected.at(x - ox, y - oy)
                    if (a == 0f && b == 0f) continue
                    lo += min(a, b)
                    hi += max(a, b)
                }
            }
            return if (hi == 0.0) 0.0 else lo / hi
        }

        private fun fromFile(file: File): Bundled {
            val bytes = file.readBytes()
            return Bundled(file.name, FontFile.read(bytes)) { w, s, v -> Font(file, w, s, v) }
        }

        private fun fromResources(context: Context): List<Bundled> {
            val seen = HashSet<Int>()
            val out = ArrayList<Bundled>()
            for (owner in listOf("sunshine.app.R\$font", "com.sunshine.app.R\$font")) {
                val type = try {
                    Class.forName(owner)
                } catch (e: ClassNotFoundException) {
                    continue
                }
                for (field in type.fields.sortedBy { it.name }) {
                    if (field.type != Int::class.javaPrimitiveType) continue
                    val id = field.getInt(null)
                    if (!seen.add(id)) continue
                    val bytes = try {
                        context.resources.openRawResource(id).use { it.readBytes() }
                    } catch (e: Exception) {
                        continue
                    }
                    if (!FontFile.isFont(bytes)) continue
                    out +=
                        Bundled("res/font/${field.name}", FontFile.read(bytes)) { w, s, v ->
                            Font(resId = id, weight = w, style = s, variationSettings = v)
                        }
                }
            }
            return out
        }

        private fun fromAssets(context: Context): List<Bundled> {
            val names = try {
                context.assets.list("fonts")?.sorted() ?: emptyList()
            } catch (e: java.io.IOException) {
                emptyList()
            }
            return names.mapNotNull { name ->
                val path = "fonts/$name"
                val bytes = try {
                    context.assets.open(path).use { it.readBytes() }
                } catch (e: java.io.IOException) {
                    return@mapNotNull null
                }
                if (!FontFile.isFont(bytes)) return@mapNotNull null
                Bundled("assets/$path", FontFile.read(bytes)) { w, s, v -> Font(path, context.assets, w, s, v) }
            }
        }

        /** Whether two numbers differ by at most [eps]. */
        fun near(a: Float, b: Float, eps: Float) = abs(a - b) <= eps
    }
}
