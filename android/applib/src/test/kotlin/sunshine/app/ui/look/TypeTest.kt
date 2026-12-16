package sunshine.app.ui.look

import android.content.Context
import androidx.compose.foundation.layout.Column
import androidx.compose.material3.Text
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.SemanticsActions
import androidx.compose.ui.test.junit4.ComposeTestRule
import androidx.compose.ui.test.junit4.v2.createEmptyComposeRule
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.text.TextLayoutResult
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.sp
import androidx.test.core.app.ApplicationProvider
import java.nio.ByteBuffer
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import sunshine.app.R

/**
 * The type of LOOK-2: the bundled faces name their families as step 138 reads them, the text face
 * has every character that the app shows (with `′` and `″` from Noto Sans, the website's decision
 * 12), every style of the scale has a size in sp (body text 16, nothing below 12), every text
 * without a style of its own takes body text, and the variable face draws its weights.
 */
@RunWith(RobolectricTestRunner::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(qualifiers = "w400dp-h850dp-xhdpi")
class TypeTest {
    @get:Rule
    val compose: ComposeTestRule = createEmptyComposeRule()

    private val context: Context = ApplicationProvider.getApplicationContext()

    private fun face(id: Int) = Sfnt(context.resources.openRawResource(id).use { it.readBytes() })

    @Test
    fun theBundledFacesNameTheirFamilies() {
        assertEquals("Atkinson Hyperlegible Next", face(R.font.atkinson_hyperlegible_next).family())
        assertEquals("Atkinson Hyperlegible Mono", face(R.font.atkinson_hyperlegible_mono).family())
    }

    @Test
    fun theTextFaceHasEveryCharacterOfTheAppsText() {
        val shown = (0x20..0x7E).toList() + "°′″–—·…’‘“”×±äöüÄÖÜéèêàâçßÉ€".map { it.code }
        val has = face(R.font.atkinson_hyperlegible_next).characters()
        assertEquals("characters without a glyph", emptyList<String>(), shown.filterNot { it in has }.map { "U+%04X".format(it) })
        val mono = face(R.font.atkinson_hyperlegible_mono).characters()
        assertEquals("the debug box's", emptyList<Int>(), (0x20..0x7E).filterNot { it in mono })
    }

    @Test
    fun everyStyleHasASizeInSpBodyTextAtLeast16AndNothingBelow12() {
        val styles: Map<String, TextStyle> =
            with(SunshineTypography) {
                mapOf(
                    "displayLarge" to displayLarge, "displayMedium" to displayMedium, "displaySmall" to displaySmall,
                    "headlineLarge" to headlineLarge, "headlineMedium" to headlineMedium, "headlineSmall" to headlineSmall,
                    "titleLarge" to titleLarge, "titleMedium" to titleMedium, "titleSmall" to titleSmall,
                    "bodyLarge" to bodyLarge, "bodyMedium" to bodyMedium, "bodySmall" to bodySmall,
                    "labelLarge" to labelLarge, "labelMedium" to labelMedium, "labelSmall" to labelSmall
                )
            }
        for ((name, style) in styles) {
            assertTrue("$name has a size in sp", style.fontSize.isSp)
            assertTrue("$name is at least 12 sp: ${style.fontSize}", style.fontSize.value >= 12f)
            assertTrue("$name has a line height in sp", style.lineHeight.isSp && style.lineHeight.value >= style.fontSize.value)
            assertEquals("$name is set in Atkinson Hyperlegible Next", Typefaces.Next, style.fontFamily)
        }
        assertEquals(16f, SunshineTypography.bodyLarge.fontSize.value)
        assertEquals(16f, SunshineTypography.bodyMedium.fontSize.value)
        assertEquals(Typefaces.Mono, TypeScale.mono.fontFamily)
        assertTrue(TypeScale.mono.fontSize.value >= 12f)
    }

    @Test
    fun aTextWithoutAStyleIsBodyTextInTheBundledFace() {
        compose.showLook { Text("Tap the map", Modifier.testTag("plain")) }
        val style = layout("plain").layoutInput.style
        assertEquals(16.sp, style.fontSize)
        assertEquals(Typefaces.Next, style.fontFamily)
    }

    @Test
    fun theBundledFaceIsDrawnAtItsWeights() {
        val text = "Interlaken 46°41′11″ N"
        val activity = compose.showLook {
            Column {
                Text(text, Modifier.testTag("regular"), style = TypeScale.bodyLarge)
                Text(text, Modifier.testTag("semibold"), style = TypeScale.bodyLarge.copy(fontWeight = FontWeight.SemiBold))
                Text(text, Modifier.testTag("platform"), style = TypeScale.bodyLarge.copy(fontFamily = FontFamily.SansSerif))
            }
        }
        fun ink(tag: String): Int = compose.shot(activity, compose.onNodeWithTag(tag)).all().count { it.red < 0.5f }
        val regular = ink("regular")
        val semibold = ink("semibold")
        assertTrue("semibold ($semibold) is darker than regular ($regular)", semibold > regular * 1.1)
        val a = compose.shot(activity, compose.onNodeWithTag("regular"))
        val b = compose.shot(activity, compose.onNodeWithTag("platform"))
        assertFalse("the bundled face is not the platform's", a.width == b.width && a.all() == b.all())
    }

    private fun layout(tag: String): TextLayoutResult {
        val results = mutableListOf<TextLayoutResult>()
        compose.onNodeWithTag(
            tag,
            useUnmergedTree = true
        ).fetchSemanticsNode().config[SemanticsActions.GetTextLayoutResult].action!!(results)
        return results.single()
    }
}

/** Just enough of an OpenType file: its names and the characters of its Unicode cmap. */
internal class Sfnt(private val bytes: ByteArray) {
    private val buf = ByteBuffer.wrap(bytes)
    private val tables: Map<String, Int> = (0 until u16(4)).associate { i ->
        val record = 12 + 16 * i
        String(bytes, record, 4, Charsets.US_ASCII) to u32(record + 8)
    }

    private fun u16(at: Int) = buf.getShort(at).toInt() and 0xFFFF

    private fun u32(at: Int) = buf.getInt(at)

    /** The name of [id] for Windows, Unicode, US English. */
    fun name(id: Int): String? {
        val t = tables.getValue("name")
        val strings = t + u16(t + 4)
        for (i in 0 until u16(t + 2)) {
            val r = t + 6 + 12 * i
            if (u16(r) == 3 && u16(r + 2) == 1 && u16(r + 4) == 0x409 && u16(r + 6) == id) {
                return String(bytes, strings + u16(r + 10), u16(r + 8), Charsets.UTF_16BE)
            }
        }
        return null
    }

    /** The typographic family (name 16), else the family (name 1). */
    fun family(): String? = name(16) ?: name(1)

    /** The characters that the format-4 Unicode cmap maps to a glyph. */
    fun characters(): Set<Int> {
        val t = tables.getValue("cmap")
        val sub = (0 until u16(t + 2)).map { t + 4 + 8 * it }.first { u16(it) == 3 && u16(it + 2) == 1 }.let { t + u32(it + 4) }
        check(u16(sub) == 4) { "a cmap of format ${u16(sub)}" }
        val segments = u16(sub + 6) / 2
        val ends = sub + 14
        val starts = ends + 2 * segments + 2
        val deltas = starts + 2 * segments
        val offsets = deltas + 2 * segments
        val out = HashSet<Int>()
        for (s in 0 until segments) {
            val start = u16(starts + 2 * s)
            val end = u16(ends + 2 * s)
            val delta = u16(deltas + 2 * s)
            val offset = u16(offsets + 2 * s)
            for (c in start..end) {
                if (c == 0xFFFF) continue
                val glyph = if (offset == 0) {
                    (c + delta) and 0xFFFF
                } else {
                    val g = u16(offsets + 2 * s + offset + 2 * (c - start))
                    if (g == 0) 0 else (g + delta) and 0xFFFF
                }
                if (glyph != 0) out += c
            }
        }
        return out
    }
}
