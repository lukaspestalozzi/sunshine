package sunshine.harness.ui

import android.view.KeyEvent
import androidx.compose.ui.geometry.Rect
import java.io.File
import java.time.LocalDate
import java.time.YearMonth
import java.util.Locale
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import sunshine.harness.app.HarnessApplication

/**
 * The parts of [Controls] that need no app: the keys of step 86 against their row in
 * `openspec/STEPS.md`, the numbers read from a slider's value text and the clock's dial, and the
 * date texts of Material 3's date picker by which step 92 finds a day and a month, how step 92
 * scrolls the dialog's list of years and which of the dialog's buttons are its month buttons.
 */
@RunWith(RobolectricTestRunner::class)
@Config(application = HarnessApplication::class)
class ControlsTest {
    @Test
    fun theKeysAreThoseOfStep86() {
        val root = System.getProperty("sunshine.root") ?: error("the system property sunshine.root is not set")
        val row = File(root, "openspec/STEPS.md").readLines().first { it.startsWith("| 86 |") }
        val passes = row.split('|')[3]
        val listed = Regex("`([^`]+)`").findAll(passes.substringAfter("A key").substringBefore(". Apps")).map { it.groupValues[1] }.toList()
        assertEquals(listed, Controls.KEYS.keys.toList())
    }

    @Test
    fun theKeysAreDeliveredWithTheirCodes() {
        assertEquals(KeyEvent.KEYCODE_DEL to 0, Controls.KEYS["Backspace"])
        assertEquals(KeyEvent.KEYCODE_TAB, Controls.KEYS["Shift+Tab"]!!.first)
        assertEquals(KeyEvent.META_SHIFT_ON, Controls.KEYS["Shift+Tab"]!!.second and KeyEvent.META_SHIFT_ON)
        assertEquals(KeyEvent.KEYCODE_PLUS to 0, Controls.KEYS["+"])
        assertEquals(KeyEvent.KEYCODE_DPAD_LEFT to 0, Controls.KEYS["ArrowLeft"])
    }

    @Test
    fun numbersAreReadFromValueTextsAndDescriptions() {
        assertEquals(15, Controls.firstNumber("15 hours"))
        assertEquals(47, Controls.firstNumber("47"))
        assertNull(Controls.firstNumber("Select hour"))
        assertEquals(20.0, Controls.number("20 %")!!, 0.0)
        assertEquals(-1.5, Controls.number("−1.5 pt")!!, 0.0)
        assertEquals(4.5, Controls.number("4,5 pt")!!, 0.0)
        assertNull(Controls.number("Off"))
    }

    @Test
    fun theDatePickersTextsAreThoseOfItsLocale() {
        val day = Controls.skeleton("yMMMMEEEEd", Locale.US)
        assertEquals("Sunday, June 21, 2026", day.format(LocalDate.of(2026, 6, 21)))
        assertEquals(LocalDate.of(2025, 12, 6), LocalDate.parse("Saturday, December 6, 2025", day))
        assertEquals("December 2025", Controls.skeleton("yMMMM", Locale.US).format(YearMonth.of(2025, 12)))
        val german = Controls.skeleton("yMMMMEEEEd", Locale.forLanguageTag("de-CH"))
        assertEquals(LocalDate.of(2026, 6, 21), LocalDate.parse(german.format(LocalDate.of(2026, 6, 21)), german))
    }

    /**
     * Emulator round 11 in landscape: the dialog placed its list of years at 92.5 to 427.5 pt and
     * showed only its band from 200 to 320 pt; the list opened on December 2025 with 2022 to 2024 in
     * its first row, so 2026 was placed above the band. The step scrolled by the placed years, on to
     * later years, and never showed 2026. It now brings the entry into the band.
     */
    @Test
    fun theListOfYearsBringsAPlacedButHiddenEntryIntoTheShownBand() {
        val list = Rect(257f, 92.5f, 593f, 427.5f)
        val shown = Rect(257f, 200f, 593f, 320f)
        val entries = years(2022..2039, list)
        for (year in listOf(2026, 2036, 2028)) {
            val by = Controls.yearScroll(year, entries, list, shown)!!
            val after = entries.getValue(year).translate(0f, -by)
            assertTrue("$year at $after is not in the band $shown", after.top >= shown.top && after.bottom <= shown.bottom)
        }
        assertTrue(Controls.yearScroll(2026, entries, list, shown)!! < 0f)
        assertTrue(Controls.yearScroll(2036, entries, list, shown)!! > 0f)
    }

    @Test
    fun theListOfYearsMovesTowardAnEntryThatIsNotPlacedByLessThanItsHeight() {
        val list = Rect(257f, 92.5f, 593f, 427.5f)
        val shown = Rect(257f, 200f, 593f, 320f)
        val entries = years(2022..2039, list)
        assertEquals(0.8f * list.height, Controls.yearScroll(2050, entries, list, shown)!!, 0.001f)
        assertEquals(-0.8f * list.height, Controls.yearScroll(2000, entries, list, shown)!!, 0.001f)
        assertNull(Controls.yearScroll(2026, entries, list, Rect(257f, 200f, 593f, 200f)))
    }

    @Test
    fun theMonthButtonsAreThoseShownLevelWithTheMonthAndNoHiddenDayBehindThem() {
        // Emulator round 13, landscape (2 px a pt): the toggle `December 2026`, the previous and
        // next month buttons, and the days of the calendar's first two rows, which lie hidden
        // behind the toggle's row (the calendar shows its rows 3 and 4 from 248 to 320 pt).
        fun px(l: Float, t: Float, r: Float, b: Float) = Rect(2 * l, 2 * t, 2 * r, 2 * b)
        val toggle = px(257f, 152f, 414.5f, 192f)
        val buttons = mutableListOf(
            RowButton(px(549f, 152f, 589f, 192f), shown = true, selectable = false),
            RowButton(px(501f, 152f, 541f, 192f), shown = true, selectable = false)
        )
        for ((i, left) in listOf(353f, 401f, 449f, 497f, 545f).withIndex()) {
            buttons.add(RowButton(px(left, 140f, left + 48f, 188f), shown = false, selectable = true))
            buttons.add(RowButton(px(257f + 48f * i, 188f, 305f + 48f * i, 236f), shown = false, selectable = true))
        }
        buttons.add(RowButton(px(449f, 236f, 497f, 284f), shown = true, selectable = true))
        assertEquals(1 to 0, Controls.monthButtonsIn(toggle, buttons))
        // A day that the window shows but that lies level with the toggle is no month button either.
        buttons.add(RowButton(px(449f, 150f, 497f, 190f), shown = true, selectable = true))
        assertEquals(1 to 0, Controls.monthButtonsIn(toggle, buttons))
        assertNull(Controls.monthButtonsIn(toggle, buttons.drop(1)))
    }

    /** Entries of [range] in rows of three from the top of [list], 48 pt high, 52 pt apart. */
    private fun years(range: IntRange, list: Rect): Map<Int, Rect> = range.associateWith { year ->
        val row = (year - range.first) / 3
        val column = (year - range.first) % 3
        val top = list.top + 4f + 52f * row
        Rect(list.left + 20f + 112f * column, top, list.left + 92f + 112f * column, top + 48f)
    }
}
