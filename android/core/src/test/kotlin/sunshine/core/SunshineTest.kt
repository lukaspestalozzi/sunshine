package sunshine.core

import java.time.LocalDate
import java.time.ZoneId
import java.util.concurrent.atomic.AtomicInteger
import java.util.concurrent.atomic.AtomicLong
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.atan
import kotlin.math.cos
import kotlin.math.exp
import kotlin.math.sin
import kotlin.math.sinh
import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** LIGHT-1, LIGHT-2, SKY-4 and INFO-6: the state of a point, the sun periods of a day and its steps' states. */
class SunshineTest {
    private val never = Cancel { false }
    private val zone = ZoneId.of("Europe/Zurich")
    private val day = dayOf(LocalDate.of(2025, 12, 21), zone)
    private val here = LatLon(46.6, 7.9)

    /** A horizon of [lower] and [upper] at every grid azimuth (incomplete where upper > lower). */
    private fun horizon(lower: (Int) -> Float, upper: (Int) -> Float = lower) =
        Horizon(FloatArray(AZIMUTHS) { lower(it) }, FloatArray(AZIMUTHS) { upper(it) })

    // LIGHT-1 and SKY-4 ------------------------------------------------------------------------

    @Test
    fun aCompleteHorizonGivesSunAboveItAndShadeAtOrBelowIt() {
        val ten = horizonOf(listOf(0.0 to 10.0))
        assertEquals(SunState.SHADE, edgeState(SunEdge(123.0, 9.99), ten))
        assertEquals(SunState.SHADE, edgeState(SunEdge(123.0, 10.0), ten))
        assertEquals(SunState.SUN, edgeState(SunEdge(123.0, 10.001), ten))
        assertEquals(SunState.SUN, edgeState(SunEdge(359.9, 60.0), ten))
    }

    @Test
    fun atNightEveryPointIsInShadeWhateverItsHorizon() {
        val low = horizonOf(listOf(0.0 to -5.0))
        val missing = horizon({ Float.NaN })
        for (h in listOf(null, low, missing)) {
            assertEquals(SunState.SHADE, edgeState(SunEdge(200.0, 0.0), h))
            assertEquals(SunState.SHADE, edgeState(SunEdge(200.0, -0.3), h))
            assertEquals(SunState.SHADE, edgeState(SunEdge(200.0, -40.0), h))
        }
        assertTrue(SunEdge(10.0, 0.0).night)
        assertFalse(SunEdge(10.0, 1e-9).night)
        // Just above 0° the sun shines over a horizon below 0°.
        assertEquals(SunState.SUN, edgeState(SunEdge(200.0, 0.001), low))
    }

    @Test
    fun withoutAHorizonTheStateIsUnknownByDay() {
        assertEquals(SunState.UNKNOWN, edgeState(SunEdge(180.0, 20.0), null))
        assertEquals(SunState.UNKNOWN, pointState(SunPosition(180.0, 20.0), null))
    }

    @Test
    fun anIncompleteHorizonGivesShadeAtOrBelowItsLowerBoundUnknownBetweenAndSunAbove() {
        val h = horizon({ 2f }, { 8f })
        assertEquals(SunState.SHADE, edgeState(SunEdge(90.0, 1.0), h))
        assertEquals(SunState.SHADE, edgeState(SunEdge(90.0, 2.0), h))
        assertEquals(SunState.UNKNOWN, edgeState(SunEdge(90.0, 2.5), h))
        assertEquals(SunState.UNKNOWN, edgeState(SunEdge(90.0, 8.0), h))
        assertEquals(SunState.SUN, edgeState(SunEdge(90.0, 8.01), h))
        // An azimuth that the trace did not compute is unknown.
        assertEquals(SunState.UNKNOWN, edgeState(SunEdge(90.0, 45.0), horizon({ Float.NaN })))
    }

    @Test
    fun betweenGridAzimuthsTheHorizonIsTakenAsTerr4AndTerr5Say() {
        // Complete everywhere at 5° but at grid azimuth 100 (25°), whose upper bound is 20°.
        val h = horizon({ 5f }, { if (it == 100) 20f else 5f })
        val between = 99.5 * AZIMUTH_STEP_DEG
        assertEquals(SunState.UNKNOWN, edgeState(SunEdge(between, 10.0), h))
        assertEquals(SunState.SUN, edgeState(SunEdge(between, 20.5), h))
        assertEquals(SunState.SHADE, edgeState(SunEdge(between, 4.0), h))
        // Between two complete neighbours the angle is interpolated linearly.
        val ramp = horizon({ it.toFloat() / 8f })
        val az = 50.25 * AZIMUTH_STEP_DEG
        assertEquals(SunState.SHADE, edgeState(SunEdge(az, 6.28125), ramp))
        assertEquals(SunState.SUN, edgeState(SunEdge(az, 6.2813), ramp))
    }

    @Test
    fun aPointComparesTheApparentUpperEdgeOfTheSunWithItsHorizon() {
        // The geometric elevation at which the upper edge (SKY-2) stands at 10°.
        val g = solve(-5.0, 20.0) { upperEdge(it) - 10.0 }
        val ten = horizonOf(listOf(0.0 to 10.0))
        assertEquals(SunState.SUN, pointState(SunPosition(180.0, g + 1e-6), ten))
        assertEquals(SunState.SHADE, pointState(SunPosition(180.0, g - 1e-6), ten))
        assertTrue("the upper edge stands above the geometric centre", g < 10.0)
        assertEquals(SunEdge(180.0, upperEdge(33.0)), sunEdge(SunPosition(180.0, 33.0)))
    }

    @Test
    fun itIsNightWhileTheUpperEdgeIsAtOrBelowZero() {
        val g0 = solve(-3.0, 1.0) { upperEdge(it) }
        assertTrue(isNight(SunPosition(0.0, g0 - 1e-6)))
        assertFalse(isNight(SunPosition(0.0, g0 + 1e-6)))
        var g = -20.0
        while (g < 20.0) {
            val p = SunPosition(0.0, g)
            assertEquals("at $g°", sunEdge(p).night, isNight(p))
            assertEquals("at $g°", !(upperEdge(g) > 0.0), isNight(p))
            g += 0.0137
        }
    }

    @Test
    fun theGridAzimuthsAroundAnAzimuth() {
        assertArrayEquals(intArrayOf(0), azimuthsAround(0.0))
        assertArrayEquals(intArrayOf(0), azimuthsAround(360.0))
        assertArrayEquals(intArrayOf(0, 1), azimuthsAround(0.1))
        assertArrayEquals(intArrayOf(360), azimuthsAround(90.0))
        assertArrayEquals(intArrayOf(AZIMUTHS - 1, 0), azimuthsAround(359.9))
        assertArrayEquals(intArrayOf(AZIMUTHS - 1), azimuthsAround(-AZIMUTH_STEP_DEG))
        assertArrayEquals(intArrayOf(860, 861), azimuthsAround(215.1))
    }

    @Test
    fun aTracedStateAgreesWithTheWholeHorizonAndReadsNothingAtNight() {
        // A hill 3 km to the south-west, 1200 m above the plain of 600 m.
        val terrain = HillTerrain(here, 600.0) { north, east -> 1200.0 * exp(-sq((north + 2100.0) / 700.0) - sq((east + 2100.0) / 700.0)) }
        val whole = traceHorizon(terrain, here, HorizonOptions(), never)!!
        var states = 0
        for (azimuth in doubleArrayOf(180.0, 200.0, 225.0, 225.1, 240.0, 270.0, 33.3)) {
            for (edge in doubleArrayOf(0.5, 5.0, 10.0, 15.0, 20.0, 25.0, 40.0)) {
                val sun = SunEdge(azimuth, edge)
                assertEquals("$azimuth°, $edge°", edgeState(sun, whole), traceState(terrain, here, sun, never))
                states++
            }
        }
        assertTrue(edgeState(SunEdge(225.0, 15.0), whole) == SunState.SHADE)
        assertTrue(edgeState(SunEdge(225.0, 40.0), whole) == SunState.SUN)
        val reads = terrain.reads
        assertEquals(SunState.SHADE, traceState(terrain, here, SunEdge(225.0, 0.0), never))
        assertEquals(SunState.SHADE, traceState(terrain, here, SunEdge(225.0, -10.0), never))
        assertEquals("no terrain is read at night (SKY-4)", reads, terrain.reads)
        // Without ground at the point there is no horizon.
        val hole = HillTerrain(here, 600.0) { north, east -> if (abs(north) < 50.0 && abs(east) < 50.0) Double.NaN else 0.0 }
        assertEquals(SunState.UNKNOWN, traceState(hole, here, SunEdge(225.0, 30.0), never))
    }

    // LIGHT-2 ----------------------------------------------------------------------------------

    /** A sun that moves with the fraction f of [day]: azimuth and geometric elevation as functions of f. */
    private fun model(day: Day, azimuth: (Double) -> Double, elevation: (Double) -> Double) = SunModel { t, _ ->
        val f = (t - day.startMs).toDouble() / (day.endMs - day.startMs)
        SunPosition(azimuth(f), elevation(f))
    }

    /** An arc from the east (f = 0) through the south to the west (f = 1), its geometric elevation at most [top]. */
    private fun arc(day: Day, top: Double) = model(day, { 90.0 + 180.0 * it }, { (top + 10.0) * sin(PI * it) - 10.0 })

    /** The instants at which the state changes, found independently: every second, then to the millisecond. */
    private fun changes(day: Day, sun: SunModel, h: Horizon?): List<Long> {
        fun state(t: Long) = edgeState(sunEdge(sun.at(t, here)), h)
        val out = ArrayList<Long>()
        var t = day.startMs
        var s = state(t)
        while (t + 1000 < day.endMs) {
            val next = state(t + 1000)
            if (next != s) {
                var lo = t
                var hi = t + 1000
                while (hi - lo > 1) {
                    val mid = (lo + hi) / 2
                    if (state(mid) == s) lo = mid else hi = mid
                }
                out += hi
                s = next
            }
            t += 1000
        }
        return out
    }

    private fun assertBoundaries(expected: List<Long>, periods: List<LongRange>) {
        val found = periods.flatMap { listOf(it.first, it.last) }
        assertEquals("boundaries ${found.map { it - day.startMs }}", expected.size, found.size)
        for (i in expected.indices) {
            assertTrue(
                "boundary $i: ${found[i]} against ${expected[i]}",
                abs(found[i] - expected[i]) <= PERIOD_PRECISION_MS + 2
            )
        }
    }

    @Test
    fun aDayBehindAHorizonOfTenDegreesHasOnePeriodWhoseBoundariesLieWithinATenthOfASecond() {
        val sun = arc(day, 30.0)
        val ten = horizonOf(listOf(0.0 to 10.0))
        val periods = sunPeriods(day, here, ten, sun).list!!
        assertEquals(1, periods.size)
        assertBoundaries(changes(day, sun, ten), periods)
    }

    @Test
    fun aPeakTowardsTheSouthSplitsTheDayIntoTwoPeriods() {
        val sun = arc(day, 30.0)
        val peak = horizonOf(listOf(0.0 to 5.0, 169.9 to 5.0, 170.0 to 45.0, 190.0 to 45.0, 190.1 to 5.0))
        val periods = sunPeriods(day, here, peak, sun).list!!
        assertEquals(2, periods.size)
        assertBoundaries(changes(day, sun, peak), periods)
        assertTrue(periods[0].last < periods[1].first)
    }

    @Test
    fun aGapOfAMinuteIsFound() {
        // The sun moves 0.125° a minute. A spike of 41° at the grid azimuth 180° (the horizon is linear
        // between grid azimuths) stands above the upper edge, near 30.3°, over about 0.15°: a minute or so.
        val sun = arc(day, 30.0)
        val spike = horizonOf(listOf(0.0 to 5.0, 179.75 to 5.0, 180.0 to 41.0, 180.25 to 5.0))
        val expected = changes(day, sun, spike)
        assertEquals(4, expected.size)
        assertTrue("the gap lasts ${expected[2] - expected[1]} ms", expected[2] - expected[1] in 60_000L..120_000L)
        assertBoundaries(expected, sunPeriods(day, here, spike, sun).list!!)
    }

    @Test
    fun thePeriodsAreUnknownWhereTheStateIsUnknownByDayButNotWhereItIsKnown() {
        val sun = arc(day, 30.0)
        // Incomplete towards the south: up to 50° there, while the sun stands near 30°.
        val south = horizon({ 5f }, { i -> if (i * AZIMUTH_STEP_DEG in 170.0..190.0) 50f else 5f })
        assertNull(sunPeriods(day, here, south, sun).list)
        // The same bounds with the sun above them: known.
        assertEquals(1, sunPeriods(day, here, south, arc(day, 70.0)).list!!.size)
        // Incomplete only where the sun never stands by day (the north-east): known.
        val north = horizon({ 5f }, { i -> if (i * AZIMUTH_STEP_DEG in 0.0..60.0) 50f else 5f })
        assertEquals(1, sunPeriods(day, here, north, sun).list!!.size)
    }

    @Test
    fun withoutAHorizonThePeriodsAreUnknownUnlessTheSunNeverRises() {
        assertNull(sunPeriods(day, here, null, arc(day, 30.0)).list)
        // A day without daylight has no period (the website's decision 18).
        val polarNight = model(day, { 180.0 }, { -5.0 + 3.0 * sin(PI * it) })
        assertEquals(emptyList<LongRange>(), sunPeriods(day, here, null, polarNight).list)
        assertEquals(emptyList<LongRange>(), sunPeriods(day, here, horizonOf(listOf(0.0 to 0.0)), polarNight).list)
    }

    @Test
    fun aDayInSunThroughoutIsOnePeriodFromItsStartToItsEnd() {
        val always = model(day, { 360.0 * it }, { 20.0 })
        val flat = horizonOf(listOf(0.0 to 0.0))
        assertEquals(listOf(day.startMs..day.endMs), sunPeriods(day, here, flat, always).list)
        // A day of 23 hours (spring forward) ends at its own end.
        val short = dayOf(LocalDate.of(2025, 3, 30), zone)
        assertEquals(23L * 3_600_000L, short.endMs - short.startMs)
        assertEquals(listOf(short.startMs..short.endMs), sunPeriods(short, here, flat, model(short, { 360.0 * it }, { 20.0 })).list)
        // A period under way at the day's start starts there.
        val setting = model(day, { 180.0 + 90.0 * it }, { 30.0 - 60.0 * it })
        val periods = sunPeriods(day, here, flat, setting).list!!
        assertEquals(1, periods.size)
        assertEquals(day.startMs, periods[0].first)
        assertBoundaries(listOf(day.startMs) + changes(day, setting, flat), periods)
    }

    @Test
    fun aDayOfNoLengthHasNoPeriod() {
        val skipped = Day(day.date, zone, day.startMs, day.startMs)
        assertEquals(emptyList<LongRange>(), sunPeriods(skipped, here, null, arc(day, 30.0)).list)
    }

    @Test
    fun theComputedSunIsTheSunOfSky1() {
        val t = day.startMs + 12 * 3_600_000L
        assertEquals(sunPosition(t, here), COMPUTED_SUN.at(t, here))
    }

    // INFO-6 -----------------------------------------------------------------------------------

    @Test
    fun eachStepTakesTheStateAtItsStartAndNightWhileTheSunIsDown() {
        val sun = arc(day, 30.0)
        val ten = horizonOf(listOf(0.0 to 10.0))
        val starts = steps(day, 5)
        val states = stepStates(day, 5, here, ten, sun)
        assertEquals(starts.size, states.size)
        var seen = HashSet<StepState>()
        for (k in starts.indices) {
            val edge = sunEdge(sun.at(starts[k], here))
            val expected = when {
                edge.upperEdgeDeg <= 0.0 -> StepState.NIGHT
                edge.upperEdgeDeg > 10.0 -> StepState.SUN
                else -> StepState.SHADE
            }
            assertEquals("step $k", expected, states[k])
            seen += states[k]
        }
        assertEquals(setOf(StepState.NIGHT, StepState.SHADE, StepState.SUN), seen)
        // Without a horizon: night where the sun is down, unknown by day.
        seen = HashSet()
        stepStates(day, 10, here, null, sun).forEach { seen += it }
        assertEquals(setOf(StepState.NIGHT, StepState.UNKNOWN), seen)
        assertEquals(steps(day, 10).size, stepStates(day, 10, here, null, sun).size)
    }

    private fun sq(x: Double) = x * x

    /** The root of an increasing [f] between [lo] and [hi], by bisection. */
    private fun solve(lo: Double, hi: Double, f: (Double) -> Double): Double {
        var a = lo
        var b = hi
        repeat(200) {
            val m = (a + b) / 2
            if (f(m) < 0) a = m else b = m
        }
        return (a + b) / 2
    }
}

/**
 * Terrain whose height is [plain] plus a function of the distance north and east of [origin] in m
 * (a local, flat approximation that is enough for tests); NaN where the function says so. It
 * counts the heights read and holds no tile.
 */
internal class HillTerrain(val origin: LatLon, val plain: Double, val f: (Double, Double) -> Double) : Terrain {
    private val counted = AtomicLong()
    private val prepared = AtomicInteger()

    /** The heights read so far. */
    val reads: Long get() = counted.get()

    /** The calls of [prepare] so far. */
    val prepares: Int get() = prepared.get()

    /** Called with the distance north and east of every height read, where set. */
    @Volatile var onRead: ((Double, Double) -> Unit)? = null

    override fun prepare(keys: Collection<TileKey>, cancel: Cancel) {
        prepared.incrementAndGet()
    }

    override fun height(p: LatLon, demZoom: Int): Double = at(p.lat, p.lon)

    override fun heightAtPixel(x: Double, y: Double, demZoom: Int): Double {
        val n = 512.0 * (1 shl demZoom)
        if (y < -0.5 || y > n - 0.5) return Double.NaN
        val lon = (x + 0.5) / n * 360.0 - 180.0
        val lat = Math.toDegrees(atan(sinh(PI * (1 - 2 * (y + 0.5) / n))))
        return at(lat, lon)
    }

    fun at(lat: Double, lon: Double): Double {
        counted.incrementAndGet()
        val north = Math.toRadians(lat - origin.lat) * EARTH_RADIUS_M
        var dLon = lon - origin.lon
        if (dLon > 180.0) dLon -= 360.0
        if (dLon < -180.0) dLon += 360.0
        val east = Math.toRadians(dLon) * EARTH_RADIUS_M * cos(Math.toRadians(origin.lat))
        onRead?.invoke(north, east)
        return plain + f(north, east)
    }

    override fun tilesRead(): Set<TileKey> = emptySet()
}
