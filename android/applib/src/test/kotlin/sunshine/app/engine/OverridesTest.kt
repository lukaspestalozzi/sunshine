package sunshine.app.engine

import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertSame
import org.junit.Assert.assertTrue
import org.junit.Test
import sunshine.core.AZIMUTHS
import sunshine.core.Horizon
import sunshine.core.LatLon
import sunshine.core.SunPosition

/** The stated horizons and the stated sun (STEPS 4.3, 4.6 items 5 and 7). */
class OverridesTest {
    private fun horizon() = Horizon(FloatArray(AZIMUTHS), FloatArray(AZIMUTHS))

    private val murren = LatLon(46.5590, 7.8920)

    @Test
    fun inUseNothingIsStated() {
        val overrides = Overrides()
        assertTrue(overrides.isEmpty())
        assertNull(overrides.horizonAt(murren))
        assertNull(overrides.sun)
    }

    @Test
    fun aStatedHorizonHoldsWithin0_00015DegreesInLatitudeAndLongitude() {
        val overrides = Overrides()
        val stated = horizon()
        overrides.stateHorizon(murren, stated)
        assertFalse(overrides.isEmpty())
        assertSame(stated, overrides.horizonAt(murren))
        assertSame(stated, overrides.horizonAt(LatLon(murren.lat + 0.00014, murren.lon - 0.00014)))
        assertSame(stated, overrides.horizonAt(LatLon(murren.lat - 0.0001, murren.lon + 0.0001)))
        assertNull(overrides.horizonAt(LatLon(murren.lat + 0.00016, murren.lon)))
        assertNull(overrides.horizonAt(LatLon(murren.lat, murren.lon - 0.00016)))
        assertNull(overrides.horizonAt(LatLon(murren.lat + 0.0005, murren.lon)))
    }

    @Test
    fun theNearerOfTwoStatedLocationsApplies() {
        val overrides = Overrides()
        val west = horizon()
        val east = horizon()
        overrides.stateHorizon(LatLon(46.0, 7.0), west)
        overrides.stateHorizon(LatLon(46.0, 7.0002), east)
        assertSame(west, overrides.horizonAt(LatLon(46.0, 7.00009)))
        assertSame(east, overrides.horizonAt(LatLon(46.0, 7.00011)))
    }

    @Test
    fun aLaterHorizonOfTheSameLocationReplacesTheFirst() {
        val overrides = Overrides()
        val first = horizon()
        val second = horizon()
        overrides.stateHorizon(murren, first)
        overrides.stateHorizon(murren, second)
        assertSame(second, overrides.horizonAt(murren))
    }

    @Test
    fun theLongitudeIsComparedAcrossTheAntimeridian() {
        val overrides = Overrides()
        val stated = horizon()
        overrides.stateHorizon(LatLon(-17.0, 179.99995), stated)
        assertSame(stated, overrides.horizonAt(LatLon(-17.0, -179.99995)))
    }

    @Test
    fun aStatedSunIsKeptUntilItIsTakenBack() {
        val overrides = Overrides()
        overrides.sun = SunPosition(180.0, 30.0)
        assertFalse(overrides.isEmpty())
        overrides.sun = null
        assertTrue(overrides.isEmpty())
    }
}
