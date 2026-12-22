package sunshine.harness.side.codec

import android.os.Parcel
import androidx.compose.ui.semantics.AccessibilityAction
import androidx.compose.ui.semantics.CollectionInfo
import androidx.compose.ui.semantics.CustomAccessibilityAction
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.ProgressBarRangeInfo
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.ScrollAxisRange
import androidx.compose.ui.semantics.SemanticsActions
import androidx.compose.ui.semantics.SemanticsConfiguration
import androidx.compose.ui.semantics.SemanticsProperties
import androidx.compose.ui.semantics.SemanticsPropertyKey
import androidx.compose.ui.state.ToggleableState
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.LinkAnnotation
import java.io.File
import java.lang.reflect.ParameterizedType
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Assert.fail
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import sunshine.app.testhook.SunshineSemantics
import sunshine.app.testhook.TapeStep

/** The codec of S2-D3: every form crosses a [Parcel] as the harness reads it; no key that the harness names lacks a codec. */
@RunWith(RobolectricTestRunner::class)
class SemanticsCodecTest {
    private val uncodedKey = SemanticsPropertyKey<Int>("SomethingUncoded")

    private fun config(): SemanticsConfiguration = SemanticsConfiguration().apply {
        set(SemanticsProperties.TestTag, "#location-button")
        set(SemanticsProperties.StateDescription, "on")
        set(SunshineSemantics.Style, "dashed")
        set(SemanticsProperties.ContentDescription, listOf("a", "b"))
        set(SunshineSemantics.NeedleTime, 1_234_567_890_123L)
        set(SunshineSemantics.Azimuth, 123.456)
        set(SemanticsProperties.Selected, true)
        set(SemanticsProperties.Focused, false)
        set(SunshineSemantics.Steps, listOf(TapeStep(0, "sun"), TapeStep(60_000, "shade")))
        set(
            SemanticsProperties.Text,
            listOf(
                AnnotatedString("Bern"),
                AnnotatedString.Builder("Read the Licence").apply {
                    addLink(LinkAnnotation.Url("https://example.org/"), 9, 16)
                }.toAnnotatedString()
            )
        )
        set(SemanticsProperties.EditableText, AnnotatedString("Thun"))
        set(SemanticsProperties.Role, Role.Switch)
        set(SemanticsProperties.LiveRegion, LiveRegionMode.Assertive)
        set(SemanticsProperties.ToggleableState, ToggleableState.Indeterminate)
        set(SemanticsProperties.ProgressBarRangeInfo, ProgressBarRangeInfo(0.25f, 0f..1f, 3))
        set(SemanticsProperties.CollectionInfo, CollectionInfo(4, 7))
        set(SemanticsProperties.VerticalScrollAxisRange, ScrollAxisRange({ 12.5f }, { 300f }, true))
        set(SemanticsProperties.Heading, Unit)
        set(SemanticsActions.OnClick, AccessibilityAction("open") { true })
        set(SemanticsActions.ScrollBy, AccessibilityAction(null) { _: Float, _: Float -> true })
        set(SemanticsActions.CustomActions, listOf(CustomAccessibilityAction("Remove") { true }))
        set(uncodedKey, 42)
    }

    private fun roundTrip(config: SemanticsConfiguration): SemanticsCodec.Copied {
        val parcel = Parcel.obtain()
        try {
            SemanticsCodec.write(parcel, config)
            parcel.setDataPosition(0)
            return SemanticsCodec.read(parcel)
        } finally {
            parcel.recycle()
        }
    }

    @Test
    fun everyFormCrossesAsTheHarnessReadsIt() {
        val original = config()
        val copy = roundTrip(original)
        assertEquals(original.map { (key, value) -> key.name to value.toString() }, copy.entries)
        for (key in listOf(
            SemanticsProperties.TestTag, SemanticsProperties.StateDescription, SunshineSemantics.Style,
            SemanticsProperties.ContentDescription, SunshineSemantics.NeedleTime, SunshineSemantics.Azimuth,
            SemanticsProperties.Selected, SemanticsProperties.Focused, SunshineSemantics.Steps, SemanticsProperties.Text,
            SemanticsProperties.EditableText, SemanticsProperties.Role, SemanticsProperties.LiveRegion,
            SemanticsProperties.ToggleableState, SemanticsProperties.ProgressBarRangeInfo, SemanticsProperties.Heading
        )) {
            assertEquals(key.name, original[key], copy.get(key))
        }
        copy.get(SemanticsProperties.CollectionInfo)!!.let {
            assertEquals(4, it.rowCount)
            assertEquals(7, it.columnCount)
        }
        copy.get(SemanticsProperties.VerticalScrollAxisRange)!!.let {
            assertEquals(12.5f, it.value())
            assertEquals(300f, it.maxValue())
            assertTrue(it.reverseScrolling)
        }
        assertEquals("open", copy.get(SemanticsActions.OnClick)!!.label)
        assertNull(copy.get(SemanticsActions.ScrollBy)!!.label)
        assertEquals(listOf("Remove"), copy.get(SemanticsActions.CustomActions)!!.map { it.label })
        assertNull(copy.get(SemanticsProperties.Disabled))
        assertFalse(copy.has(SemanticsProperties.Disabled))
    }

    @Test
    fun aKeyWithoutACodecIsDescribedButNotRead() {
        val copy = roundTrip(config())
        assertTrue(copy.has(uncodedKey))
        assertTrue(copy.entries.contains("SomethingUncoded" to "42"))
        try {
            copy.get(uncodedKey)
            fail("expected NoCodec")
        } catch (e: SemanticsCodec.NoCodec) {
            assertTrue(e.message!!.contains("SomethingUncoded"))
        }
    }

    /** Reads the harness's sources, as check-boundaries.mjs does: each key that they name has a codec, or is an action. */
    @Test
    fun everyKeyThatTheHarnessNamesHasACodec() {
        val root = File(System.getProperty("sunshine.root")!!, "android/harness/src/main/kotlin/sunshine/harness")
        val reference = Regex("""\b(SemanticsProperties|SemanticsActions|SunshineSemantics)\.([A-Z][A-Za-z]*)\b""")
        val holders = mapOf(
            "SemanticsProperties" to SemanticsProperties,
            "SemanticsActions" to SemanticsActions,
            "SunshineSemantics" to SunshineSemantics
        )
        val missing = sortedSetOf<String>()
        var seen = 0
        root.walkTopDown()
            .filter {
                it.isFile && it.extension == "kt" && !it.path.contains("/side/local/") && !it.path.contains("/stub/") &&
                    !it.path.contains("/app/")
            }
            .forEach { file ->
                reference.findAll(file.readText()).forEach { match ->
                    val (holder, member) = match.destructured
                    val getter = holders.getValue(holder).javaClass.getMethod("get$member")
                    val key = getter.invoke(holders.getValue(holder)) as SemanticsPropertyKey<*>
                    seen++
                    if (key.name !in SemanticsCodec.names && !isAction(getter.genericReturnType)) missing += "$holder.$member"
                }
            }
        assertTrue("the sources name no keys: the reading is broken", seen > 20)
        assertEquals("keys that the harness reads without a codec (S2-D3)", emptySet<String>(), missing)
    }

    private fun isAction(type: java.lang.reflect.Type): Boolean {
        val argument = (type as? ParameterizedType)?.actualTypeArguments?.firstOrNull() ?: return false
        val raw = (argument as? ParameterizedType)?.rawType ?: argument
        return raw == AccessibilityAction::class.java
    }
}
