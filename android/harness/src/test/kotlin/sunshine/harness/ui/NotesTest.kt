package sunshine.harness.ui

import androidx.compose.ui.geometry.Rect
import org.junit.Assert.assertEquals
import org.junit.Assert.assertThrows
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import sunshine.harness.app.HarnessApplication
import sunshine.harness.run.Scenario
import sunshine.harness.run.StepFailed
import sunshine.harness.world.World

/** The notes of step 221 ([Notes]): kept per scenario's world, texts and bounds apart, read by steps 222 and 226. */
@RunWith(RobolectricTestRunner::class)
@Config(application = HarnessApplication::class)
class NotesTest {
    private fun world(name: String) =
        World(Scenario("t: $name", "t", name, emptyList(), "t.feature", 1, null, false, false, false, null, null, emptyList()))

    @Test
    fun aNoteIsReadBackUnderItsLabel() {
        val world = world("read")
        Notes.put(world, "azimuth", text = "Azimuth 180°")
        Notes.put(world, "chip", bounds = Rect(1f, 2f, 3f, 4f))
        assertEquals("Azimuth 180°", Notes.text(world, "azimuth"))
        assertEquals(Rect(1f, 2f, 3f, 4f), Notes.bounds(world, "chip"))
    }

    @Test
    fun textsAndBoundsAreKeptApartUnderOneLabel() {
        val world = world("apart")
        Notes.put(world, "x", text = "a text")
        Notes.put(world, "x", bounds = Rect(0f, 0f, 10f, 10f))
        assertEquals("a text", Notes.text(world, "x"))
        assertEquals(Rect(0f, 0f, 10f, 10f), Notes.bounds(world, "x"))
    }

    @Test
    fun aNewNoteReplacesTheEarlierOneOfItsKind() {
        val world = world("replace")
        Notes.put(world, "periods", text = "first")
        Notes.put(world, "periods", text = "second")
        assertEquals("second", Notes.text(world, "periods"))
    }

    @Test
    fun aMissingNoteFailsAndNamesWhatIsNoted() {
        val world = world("missing")
        val none = assertThrows(StepFailed::class.java) { Notes.text(world, "periods") }
        assertEquals("no text is noted as `periods` (nothing is noted)", none.message)
        Notes.put(world, "chip", bounds = Rect(0f, 0f, 1f, 1f))
        val other = assertThrows(StepFailed::class.java) { Notes.text(world, "chip") }
        assertEquals("no text is noted as `chip` (noted: bounds `chip`)", other.message)
        val bounds = assertThrows(StepFailed::class.java) { Notes.bounds(world, "periods") }
        assertTrue(bounds.message!!.startsWith("no bounds are noted as `periods`"))
    }

    @Test
    fun nothingCarriesOverToAnotherScenario() {
        val first = world("first")
        Notes.put(first, "log", text = "kept")
        val second = world("second")
        assertThrows(StepFailed::class.java) { Notes.text(second, "log") }
        assertEquals("kept", Notes.text(first, "log"))
    }
}
