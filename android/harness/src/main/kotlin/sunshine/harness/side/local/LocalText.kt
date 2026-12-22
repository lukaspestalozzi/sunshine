package sunshine.harness.side.local

import android.content.Context
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Canvas
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.asAndroidBitmap
import androidx.compose.ui.graphics.drawscope.CanvasDrawScope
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
import androidx.compose.ui.unit.IntSize
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.TextUnit
import kotlin.math.max
import sunshine.harness.side.Coverage
import sunshine.harness.side.UiTextLayout
import sunshine.harness.ui.Fonts

/** Compose's text layouts on the app's side (S2-D4): reduced for the harness, and laid out again in other fonts. */
internal object LocalText {
    /** [layout] reduced to what the harness reads. */
    fun reduce(layout: TextLayoutResult): UiTextLayout {
        val input = layout.layoutInput
        val sizes = ArrayList<Float>()
        with(input.density) {
            if (input.style.fontSize != TextUnit.Unspecified) sizes += input.style.fontSize.toPx()
            for (span in input.text.spanStyles) if (span.item.fontSize != TextUnit.Unspecified) sizes += span.item.fontSize.toPx()
        }
        val lines = (0 until layout.lineCount).map { i ->
            UiTextLayout.Line(
                start = layout.getLineStart(i),
                end = layout.getLineEnd(i),
                visibleEnd = layout.getLineEnd(i, visibleEnd = true),
                top = layout.getLineTop(i),
                bottom = layout.getLineBottom(i),
                left = layout.getLineLeft(i),
                right = layout.getLineRight(i),
                ellipsized = layout.isLineEllipsized(i)
            )
        }
        return UiTextLayout(input.text.text, IntSize(layout.size.width, layout.size.height), lines, sizes)
    }

    /** [layout]'s text laid out and drawn again in [files], black on nothing: its alpha per pixel, 0 to 1. Main thread. */
    fun render(context: Context, layout: TextLayoutResult, files: List<Fonts.Bundled>): Coverage {
        val input = layout.layoutInput
        val family = FontFamily(fonts(files))
        val text = AnnotatedString(
            input.text.text,
            input.text.spanStyles.map {
                AnnotatedString.Range(it.item.copy(fontFamily = null, color = Color.Unspecified), it.start, it.end)
            },
            input.text.paragraphStyles
        )
        val measurer = TextMeasurer(createFontFamilyResolver(context), input.density, input.layoutDirection, 0)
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
        return Coverage(w, h, FloatArray(w * h) { (argb[it] ushr 24) / 255f })
    }

    /** Compose fonts of [files]: each at its own weight and style; a variable file at every weight of its axis. */
    private fun fonts(files: List<Fonts.Bundled>): List<Font> = files.flatMap { b ->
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
}
