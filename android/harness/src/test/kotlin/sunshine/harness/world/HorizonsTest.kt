package sunshine.harness.world

import androidx.test.core.app.ApplicationProvider
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNotSame
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Assert.fail
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Robolectric
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import sunshine.app.engine.Overrides
import sunshine.app.ui.MainActivity
import sunshine.core.LatLon
import sunshine.core.SunPosition
import sunshine.harness.app.HarnessApplication
import sunshine.harness.app.HarnessPlatform
import sunshine.harness.geo.Position
import sunshine.harness.side.local.LocalHorizons

/**
 * The horizons of steps 23 and 24 and the sun of step 202 (STEPS.md 4.3, 4.6 items 5 and 7): read
 * as the steps define them, and written into `AppGraph.overrides` of the running app and of every
 * graph that a later launch builds, before its activity is created.
 */
@RunWith(RobolectricTestRunner::class)
@Config(application = HarnessApplication::class)
class HorizonsTest {
    private val app: HarnessApplication = ApplicationProvider.getApplicationContext()
    private val interlaken = Position(46.6863, 7.8632)

    @After
    fun close() {
        (app.platform as HarnessPlatform).close()
    }

    private fun table(vararg rows: List<String>) = listOf(listOf("azimuths", "angle", "upper")) + rows.toList()

    private fun message(block: () -> Unit): String = try {
        block()
        fail("accepted")
        ""
    } catch (e: IllegalArgumentException) {
        e.message!!
    }

    @Test
    fun step23IsCompleteAtOneAngleEverywhere() {
        val p = Horizons.complete(-1.5)
        assertEquals(1440, p.lowerDeg.size)
        for (i in 0 until 1440) {
            assertEquals(-1.5, p.lowerDeg[i], 0.0)
            assertTrue(p.completeAt(i))
        }
        assertEquals("a horizon angle lies between −90° and 90°, found 95.0°", message { Horizons.complete(95.0) })
    }

    @Test
    fun step24TakesRowsInOrderLaterOnesOverridingEarlierOnes() {
        val p = Horizons.fromTable(
            table(
                listOf("0°–359.75°", "-1°", "80°"),
                listOf("170°–190°", "10°", ""),
                listOf("350°–10°", "5°", "15°"),
                listOf("90.25°", "40°", ""),
                listOf("300°", "20°", "10°")
            )
        )
        fun at(deg: Double) = (deg / 0.25).toInt()
        // The first row: incomplete from −1° to 80°.
        assertEquals(-1.0, p.lowerDeg[at(45.0)], 0.0)
        assertEquals(80.0, p.upperDeg[at(45.0)], 0.0)
        assertTrue(!p.completeAt(at(45.0)))
        // 170° to 190°, both included: complete at 10°.
        for (deg in listOf(170.0, 180.0, 190.0)) {
            assertEquals(10.0, p.lowerDeg[at(deg)], 0.0)
            assertTrue(p.completeAt(at(deg)))
        }
        assertEquals(-1.0, p.lowerDeg[at(190.25)], 0.0)
        assertEquals(-1.0, p.lowerDeg[at(169.75)], 0.0)
        // Clockwise across north: 350° to 10°.
        for (deg in listOf(350.0, 359.75, 0.0, 10.0)) {
            assertEquals(5.0, p.lowerDeg[at(deg)], 0.0)
            assertEquals(15.0, p.upperDeg[at(deg)], 0.0)
        }
        assertEquals(-1.0, p.lowerDeg[at(10.25)], 0.0)
        // One grid azimuth.
        assertEquals(40.0, p.lowerDeg[at(90.25)], 0.0)
        assertEquals(-1.0, p.lowerDeg[at(90.0)], 0.0)
        // An upper bound below the lower: complete (TERR-5).
        assertTrue(p.completeAt(at(300.0)))
        assertEquals(20.0, p.upperDeg[at(300.0)], 0.0)
        // As the app's type.
        val h = p.toHorizon()
        assertEquals(10f, h.lowerDeg[at(180.0)])
        assertEquals(10f, h.upperDeg[at(180.0)])
        assertEquals(80f, h.upperDeg[at(45.0)])
    }

    @Test
    fun step24RefusesRowsThatLeaveAzimuthsOutOrStandBetweenTheGrid() {
        assertEquals(
            "the rows leave 1122 grid azimuth(s) without an angle, the first 40.25°",
            message { Horizons.fromTable(table(listOf("0°–40°", "10°", ""), listOf("200°–239°", "5°", "20°"))) }
        )
        assertEquals(
            "row 2: `10.1°`: 10.1° is no grid azimuth (every 0.25°, TERR-4)",
            message { Horizons.fromTable(table(listOf("0°–359.75°", "10°", ""), listOf("10.1°", "20°", ""))) }
        )
        assertTrue(message { Horizons.fromTable(table(listOf("0°–359.75°", "ten", ""))) }.contains("is no angle"))
        assertTrue(message { Horizons.fromTable(table(listOf("0°–359.75°", "95°", ""))) }.contains("between −90° and 90°"))
        assertTrue(message { Horizons.fromTable(listOf(listOf("azimuths", "angle"))) }.contains("expected azimuths, angle, upper"))
        // `0°–360°` holds every grid azimuth too.
        val all = Horizons.fromTable(table(listOf("0°–360°", "3°", "")))
        for (i in 0 until 1440) assertEquals(3.0, all.lowerDeg[i], 0.0)
    }

    @Test
    fun step202StatesAGeometricElevationAndAnAzimuthFromNorth() {
        val h = Horizons()
        h.stateSun(-10.0, -12.34)
        assertEquals(Horizons.Sun(350.0, -12.34), h.sun)
        h.stateSun(360.0, 90.0)
        assertEquals(Horizons.Sun(0.0, 90.0), h.sun)
        assertEquals("a geometric elevation lies between −90° and 90°, found 95.0°", message { h.stateSun(180.0, 95.0) })
        assertEquals(Horizons.Sun(0.0, 90.0), h.sun)
    }

    @Test
    fun whatIsStatedIsWrittenIntoTheOverrides() {
        val h = Horizons()
        val overrides = Overrides()
        h.applyTo(overrides)
        assertTrue(overrides.isEmpty())
        h.state(interlaken, Horizons.complete(7.0))
        h.state(interlaken, Horizons.complete(8.0))
        h.state(Position(47.0, 8.0), Horizons.complete(-2.0))
        h.stateSun(123.0, 4.5)
        h.applyTo(overrides)
        assertEquals(8f, overrides.horizonAt(LatLon(46.6864, 7.8633))!!.lowerDeg[100])
        assertEquals(-2f, overrides.horizonAt(LatLon(47.0, 8.0))!!.lowerDeg[0])
        assertNull(overrides.horizonAt(LatLon(46.69, 7.8632)))
        assertEquals(SunPosition(123.0, 4.5), overrides.sun)
    }

    @Test
    fun eachGraphOfALaterLaunchHasWhatIsStatedBeforeItsActivityIsCreated() {
        val h = Horizons()
        h.state(interlaken, Horizons.complete(12.0))
        h.stateSun(200.0, 15.0)
        var current = true
        LocalHorizons.reach(app, h) { current }
        LocalHorizons.reach(app, h) { current }

        val first = Robolectric.buildActivity(MainActivity::class.java).create()
        val overrides = app.graph.overrides
        assertEquals(12f, overrides.horizonAt(LatLon(interlaken.lat, interlaken.lon))!!.lowerDeg[0])
        assertEquals(SunPosition(200.0, 15.0), overrides.sun)
        first.destroy()

        // The process ends; what is stated since reaches the next launch's graph too.
        app.endProcess()
        h.state(Position(47.0, 8.0), Horizons.complete(-1.0))
        val second = Robolectric.buildActivity(MainActivity::class.java).create()
        assertNotSame(overrides, app.graph.overrides)
        assertNotNull(app.graph.overrides.horizonAt(LatLon(interlaken.lat, interlaken.lon)))
        assertEquals(-1f, app.graph.overrides.horizonAt(LatLon(47.0, 8.0))!!.lowerDeg[0])
        second.destroy()

        // A hook left from another scenario writes nothing.
        current = false
        app.endProcess()
        Robolectric.buildActivity(MainActivity::class.java).create().destroy()
        assertTrue(app.graph.overrides.isEmpty())
    }
}
