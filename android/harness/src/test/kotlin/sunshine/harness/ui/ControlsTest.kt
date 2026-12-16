package sunshine.harness.ui

import android.view.KeyEvent
import java.io.File
import java.time.LocalDate
import java.time.YearMonth
import java.util.Locale
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import sunshine.harness.app.HarnessApplication

/**
 * The parts of [Controls] that need no app: the keys of step 86 against their row in
 * `openspec/STEPS.md`, the numbers read from a slider's value text and the clock's dial, and the
 * date texts of Material 3's date picker by which step 92 finds a day and a month.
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
}
