package sunshine.core

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class TypesTest {
    @Test
    fun valuesAreEqualByContent() {
        val interlaken = LatLon(46.6863, 7.8632)
        assertEquals(Camera(interlaken, 12.0), Camera(LatLon(46.6863, 7.8632), 12.0))
        assertNotEquals(Camera(interlaken, 12.0), Camera(interlaken, 12.5))
        assertEquals(ViewArea(interlaken, 12.0, 400.0, 850.0).copy(zoom = 13.0).zoom, 13.0, 0.0)
    }

    @Test
    fun theStatesAreThoseOfTheSpec() {
        // LIGHT-1: sun, shade or unknown; INFO-6: a step is also night or not computed yet.
        assertEquals(listOf("SUN", "SHADE", "UNKNOWN"), SunState.entries.map { it.name })
        assertEquals(listOf("NIGHT", "SUN", "SHADE", "UNKNOWN", "NOT_COMPUTED"), StepState.entries.map { it.name })
    }

    @Test
    fun cancelAsksEachTime() {
        var wanted = true
        val cancel = Cancel { !wanted }
        assertFalse(cancel.cancelled())
        wanted = false
        assertTrue(cancel.cancelled())
    }
}
