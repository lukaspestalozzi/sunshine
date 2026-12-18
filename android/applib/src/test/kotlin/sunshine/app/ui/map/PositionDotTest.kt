package sunshine.app.ui.map

import org.junit.Assert.assertEquals
import org.junit.Test
import sunshine.app.platform.Position
import sunshine.app.ui.look.Palette
import sunshine.core.Camera
import sunshine.core.LatLon
import sunshine.core.metresPerPt
import sunshine.core.worldSizePt

/** Where the position's dot and its accuracy circle stand on the map, and their colours (POS-4). */
class PositionDotTest {
    @Test
    fun theDotOfThePositionAtTheCentreStandsAtTheCentre() {
        val camera = Camera(LatLon(46.6863, 7.8632), 12.0)
        val (dx, dy) = offsetPt(camera, Position(46.6863, 7.8632, 10.0))
        assertEquals(0.0, dx, 1e-9)
        assertEquals(0.0, dy, 1e-9)
    }

    @Test
    fun aPositionEastAndNorthStandsRightAndUp() {
        val camera = Camera(LatLon(46.6863, 7.8632), 12.0)
        val (dx, dy) = offsetPt(camera, Position(46.6963, 7.8732, 10.0))
        // 0.01° of longitude at zoom 12: the world's width / 36000.
        assertEquals(worldSizePt(12.0) / 36_000.0, dx, 1e-6)
        assertEquals(true, dy < 0)
    }

    @Test
    fun longitudeTakesTheShorterWayRoundTheWorld() {
        val camera = Camera(LatLon(0.0, 179.9), 3.0)
        val (dx, _) = offsetPt(camera, Position(0.0, -179.9, null))
        assertEquals(worldSizePt(3.0) * 0.2 / 360.0, dx, 1e-6)
    }

    @Test
    fun theAccuracyCircleHasTheAccuracyAsItsRadius() {
        val diameter = accuracyDiameterDp(30.0, 46.6863, 15.0, 2f)
        assertEquals((60.0 / metresPerPt(46.6863, 15.0)).toFloat(), diameter.value, 1e-3f)
    }

    @Test
    fun aHugeAccuracyCircleIsCappedToWhatALayoutHolds() {
        val diameter = accuracyDiameterDp(500_000.0, 46.6863, 18.0, 2f)
        assertEquals(15_000f, diameter.value, 1e-3f)
    }

    @Test
    fun aFreshDotIsRedAndAnOldOneGrey() {
        assertEquals(Palette.Here, dotColour(fresh = true))
        assertEquals(Palette.Stale, dotColour(fresh = false))
    }
}
