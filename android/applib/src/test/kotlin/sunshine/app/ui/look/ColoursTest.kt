package sunshine.app.ui.look

import androidx.compose.foundation.layout.Column
import androidx.compose.material3.ColorScheme
import androidx.compose.material3.MaterialTheme
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.test.junit4.ComposeTestRule
import androidx.compose.ui.test.junit4.v2.createEmptyComposeRule
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.test.onNodeWithText
import org.junit.Assert.assertEquals
import org.junit.Assert.assertSame
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode

/**
 * The colours of LOOK-1 and the contrast of LOOK-5, read from the pixels that the app's surfaces
 * and primitives draw: Paper surfaces, Ink text and icons, Slate secondary text, Sun with Ink for
 * the primary action and what is on, Here for a destructive action; the same with the device's
 * dark mode on (a light appearance only, no colours of the wallpaper).
 */
@RunWith(RobolectricTestRunner::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(qualifiers = "w400dp-h850dp-xhdpi")
class ColoursTest {
    @get:Rule
    val compose: ComposeTestRule = createEmptyComposeRule()

    @Test
    fun theTenColoursAreThoseOfLook1() {
        val table: List<Pair<String, Long>> =
            listOf(
                "Paper" to 0xFFFFFFFF,
                "Ink" to 0xFF14202B,
                "Slate" to 0xFF4A5866,
                "Sun" to 0xFFFFC400,
                "Shade" to 0xFF3A6496,
                "Night" to 0xFF0E1B2C,
                "Fog" to 0xFFE1E6EB,
                "Hatch" to 0xFF66717D,
                "Here" to 0xFFD42A20,
                "Stale" to 0xFF8A949E
            )
        assertEquals(table.map { (name, value) -> name to Color(value) }, Palette.named)
    }

    @Test
    fun textMeetsTheContrastOfLook5() {
        fun atLeast(ratio: Double, text: Color, ground: Color, what: String) {
            val c = contrast(shown(text, ground), ground)
            assertTrue("$what: %.2f:1 is at least $ratio:1".format(c), c >= ratio)
        }
        atLeast(7.0, Palette.Ink, Palette.Paper, "Ink on Paper")
        atLeast(7.0, Palette.Slate, Palette.Paper, "Slate on Paper")
        atLeast(7.0, Palette.Ink, Palette.Sun, "Ink on Sun")
        atLeast(7.0, Palette.Ink, Palette.Fog, "Ink on Fog")
        atLeast(5.0, Palette.Here, Palette.Paper, "Here on Paper (destructive)")
        atLeast(5.0, Palette.Disabled, Palette.Paper, "a disabled label on Paper")
        atLeast(5.0, Palette.Paper, Palette.Shade, "white on Shade")
    }

    @Test
    fun materialsRolesTakeTheColoursOfLook1() {
        with(SunshineColors) {
            for (surface in listOf(background, surface, surfaceVariant, surfaceContainer, surfaceContainerHigh, surfaceContainerHighest)) {
                assertEquals(Palette.Paper, surface)
            }
            assertEquals(Palette.Paper, surfaceTint)
            assertEquals(Palette.Ink, onBackground)
            assertEquals(Palette.Ink, onSurface)
            assertEquals(Palette.Slate, onSurfaceVariant)
            assertEquals(Palette.Sun, primary)
            assertEquals(Palette.Ink, onPrimary)
            assertEquals(Palette.Here, error)
        }
    }

    @Test
    fun aPageIsPaperWithAnInkTitleAndSlateValues() {
        val activity = compose.showLook {
            PageScaffold(title = "Settings", onBack = {}, titleModifier = Modifier.testTag("title")) {
                ListRow("Shade resolution", "Normal")
            }
        }
        val shot = compose.windowShot(activity)
        for ((x, y) in listOf(0 to 0, shot.width - 1 to 0, 0 to shot.height - 1, shot.width - 1 to shot.height - 1)) {
            assertEquals("pixel $x, $y", Palette.Paper, shot[x, y])
        }
        assertDrawnIn(
            "the title",
            compose.shot(activity, compose.onNodeWithTag("title", useUnmergedTree = true)),
            Palette.Ink,
            Palette.Paper
        )
        assertDrawnIn(
            "an entry's label",
            compose.shot(activity, compose.onNodeWithText("Shade resolution", useUnmergedTree = true)),
            Palette.Ink,
            Palette.Paper
        )
        assertDrawnIn(
            "an entry's value",
            compose.shot(activity, compose.onNodeWithText("Normal", useUnmergedTree = true)),
            Palette.Slate,
            Palette.Paper
        )
    }

    @Test
    fun thePrimaryActionIsSunWithInkText() {
        val activity = compose.showLook { PrimaryButton("Download", onClick = {}, Modifier.testTag("primary")) }
        val pixels = compose.shot(activity, compose.onNodeWithTag("primary")).all()
        assertTrue("the button is mostly Sun", pixels.count { near(it, Palette.Sun) } > pixels.size / 2)
        assertTrue("its text is Ink", pixels.any { near(it, Palette.Ink) })
        val stray = pixels.filterNot { isMix(it, Palette.Sun, Palette.Ink) || isMix(it, Palette.Sun, Palette.Paper) }
        assertTrue("only Sun, Ink and the Paper around its corners: ${stray.take(3)}", stray.isEmpty())
    }

    @Test
    fun theOtherActionsAreInkAndTheDestructiveOneIsHere() {
        val activity = compose.showLook {
            Column {
                SecondaryButton("Cancel", onClick = {}, Modifier.testTag("secondary"))
                TextAction("Got it", onClick = {}, Modifier.testTag("text"))
                DestructiveAction("Delete", onClick = {}, Modifier.testTag("destructive"))
            }
        }
        assertDrawnIn("a secondary button", compose.shot(activity, compose.onNodeWithTag("secondary")), Palette.Ink, Palette.Paper)
        assertDrawnIn("a text action", compose.shot(activity, compose.onNodeWithTag("text")), Palette.Ink, Palette.Paper)
        assertDrawnIn(
            "a destructive action",
            compose.shot(activity, compose.onNodeWithTag("destructive")),
            Palette.Here,
            Palette.Paper
        )
    }

    @Test
    fun iconsAreInkUnlessTheirMeaningAsksForAnotherColour() {
        val activity = compose.showLook {
            Column {
                SymbolIcon(Symbol.SETTINGS, Modifier.testTag("ink"))
                SymbolIcon(Symbol.MY_LOCATION, Modifier.testTag("here"), tint = Palette.Here)
                SymbolButton(Symbol.SEARCH, "Search places", onClick = {}, Modifier.testTag("button"))
            }
        }
        assertDrawnIn("an icon", compose.shot(activity, compose.onNodeWithTag("ink")), Palette.Ink, Palette.Paper)
        assertDrawnIn("an icon in Here", compose.shot(activity, compose.onNodeWithTag("here")), Palette.Here, Palette.Paper)
        assertDrawnIn("an icon button", compose.shot(activity, compose.onNodeWithTag("button")), Palette.Ink, Palette.Paper)
    }

    @Test
    fun whatIsOnIsSunWithInk() {
        val activity = compose.showLook {
            Column {
                SunSwitch(on = true, onChange = {}, Modifier.testTag("on"))
                SunSwitch(on = false, onChange = {}, Modifier.testTag("off"))
            }
        }
        val on = compose.shot(activity, compose.onNodeWithTag("on")).all()
        assertTrue("an on switch shows Sun", on.any { near(it, Palette.Sun) })
        assertTrue("and Ink", on.any { near(it, Palette.Ink) })
        assertDrawnIn("an off switch", compose.shot(activity, compose.onNodeWithTag("off")), Palette.Ink, Palette.Paper)
    }

    @Test
    fun aNoticeIsInkOnPaper() {
        val activity = compose.showLook { Notice("You are offline.", textModifier = Modifier.testTag("notice")) }
        assertDrawnIn(
            "a notice's text",
            compose.shot(activity, compose.onNodeWithTag("notice", useUnmergedTree = true)),
            Palette.Ink,
            Palette.Paper
        )
    }

    @Test
    @Config(qualifiers = "w400dp-h850dp-night-xhdpi")
    fun theDevicesDarkModeChangesNothing() {
        var scheme: ColorScheme? = null
        val activity = compose.showLook {
            scheme = MaterialTheme.colorScheme
            PageScaffold(title = "Settings", onBack = {}, titleModifier = Modifier.testTag("title")) {}
        }
        assertSame(SunshineColors, scheme)
        val shot = compose.windowShot(activity)
        assertEquals(Palette.Paper, shot[0, shot.height - 1])
        assertDrawnIn(
            "the title",
            compose.shot(activity, compose.onNodeWithTag("title", useUnmergedTree = true)),
            Palette.Ink,
            Palette.Paper
        )
    }
}
