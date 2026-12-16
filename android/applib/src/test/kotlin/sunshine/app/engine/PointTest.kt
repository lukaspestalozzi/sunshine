package sunshine.app.engine

import android.content.Context
import android.os.Handler
import android.os.Looper
import androidx.compose.runtime.State
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.test.core.app.ApplicationProvider
import java.time.ZoneId
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertSame
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import sunshine.app.data.Connectivity
import sunshine.app.data.ElevationStore
import sunshine.app.data.FakeClock
import sunshine.app.data.FakeConnectivity
import sunshine.app.data.FakeHttp
import sunshine.app.data.Scheduler
import sunshine.app.data.Settings
import sunshine.app.data.TileStore
import sunshine.app.data.demBody
import sunshine.app.data.heightDecoder
import sunshine.app.platform.AndroidStorage
import sunshine.app.platform.Cancellable
import sunshine.app.platform.RealTasks
import sunshine.app.platform.runMainFor
import sunshine.app.platform.runMainUntil
import sunshine.app.testhook.ComputationKind
import sunshine.core.AZIMUTHS
import sunshine.core.Day
import sunshine.core.Horizon
import sunshine.core.LatLon
import sunshine.core.MINUTE_MS
import sunshine.core.Periods
import sunshine.core.StepState
import sunshine.core.SunPosition
import sunshine.core.dayOf
import sunshine.core.horizonOf
import sunshine.core.steps

/**
 * Sunshine at the crosshair (INFO-2, INFO-6 to INFO-8, LIGHT-1, LIGHT-2, STATE-1, the website's
 * decisions 17 and 18): the horizon once at rest, night at once, the day's periods and steps, the
 * badge's state, a move, a zoom, a change of date or time, the polar night, a stated sun, the
 * network's return, and the strip's steps with the overlay's. Real pools over the main looper; the
 * network is the test's ([FakeHttp]), storage Robolectric's.
 */
@RunWith(RobolectricTestRunner::class)
class PointTest {
    private val context: Context = ApplicationProvider.getApplicationContext()
    private val clock = FakeClock()
    private val tasks = RealTasks(4, Handler(Looper.getMainLooper()))
    private val http = FakeHttp(clock)
    private val hook = EngineHook()
    private val answered = HashSet<FakeHttp.Exchange>()
    private val overrides = Overrides()
    private lateinit var network: FakeConnectivity
    private lateinit var connectivity: Connectivity
    private lateinit var scheduler: Scheduler
    private lateinit var tiles: TileStore
    private lateinit var elevation: ElevationStore
    private lateinit var compute: Compute
    private lateinit var camera: FakeCamera
    private lateinit var selection: FakeSelection
    private lateinit var point: Point

    private fun build(at: LatLon = INTERLAKEN, instantMs: Long = NOON, zone: ZoneId = ZURICH, online: Boolean = true, cores: Int = 4) {
        network = FakeConnectivity(online)
        val platform = EnginePlatform(tasks, cores, clock, http, network, AndroidStorage(context), heightDecoder, hook)
        connectivity = Connectivity(platform)
        scheduler = Scheduler(platform, connectivity)
        tiles = TileStore(platform)
        elevation = ElevationStore(platform, scheduler, tiles, connectivity)
        compute = Compute(platform)
        camera = FakeCamera(at)
        selection = FakeSelection(instantMs, zone)
        point = Point(platform, camera, selection, Settings(platform), elevation, compute, Stats(platform), overrides)
    }

    @After
    fun close() {
        if (::point.isInitialized) {
            point.close()
            compute.close()
            elevation.close()
            scheduler.close()
            tiles.close()
            connectivity.close()
        }
        tasks.shutdown()
    }

    /** The selected time as the engine reads it, changed by the test. */
    private class FakeSelection(instantMs: Long, private val zone: ZoneId) : SelectionInput {
        private val selected = mutableLongStateOf(instantMs)
        private val selectedDay = mutableStateOf(dayOf(instantMs, zone))
        private val listeners = ArrayList<() -> Unit>()

        override val instant: State<Long> = selected
        override val day: State<Day> = selectedDay

        override fun listen(listener: () -> Unit): Cancellable {
            listeners += listener
            return Cancellable { listeners -= listener }
        }

        fun select(instantMs: Long) {
            selected.longValue = instantMs
            selectedDay.value = dayOf(instantMs, zone)
            listeners.toList().forEach { it() }
        }
    }

    private fun settle() {
        runMainFor(30)
        runMainUntil { tasks.busy.count() == 0 }
    }

    /** Answers every elevation request, as sent, until the app is idle: [status] 200 with flat ground of [heightM], or a failure status. */
    private fun answerAll(status: Int = 200, heightM: Int = 50) {
        runMainUntil {
            for (exchange in http.open()) {
                if (exchange in answered) continue
                answered += exchange
                if (status == 200) exchange.answer(200, emptyMap(), demBody(heightM)) else exchange.answer(status)
            }
            tasks.busy.count() == 0 && http.open().all { it in answered }
        }
        settle()
    }

    private fun horizonsStarted(): Int = hook.events.count { it.started && it.computation.kind == ComputationKind.HORIZON }

    private fun stepAt(hour: Int, minute: Int = 0): StepState {
        val day = point.stepsDay.value!!
        val i = ((hour * 60 + minute) * MINUTE_MS / (POINT_STEP_MINUTES * MINUTE_MS)).toInt()
        assertEquals(day, selection.day.value)
        return point.steps.value[i]
    }

    private fun complete(angleDeg: Double): Horizon = horizonOf(listOf(0.0 to angleDeg))

    private fun bounded(lowerDeg: Float, upperDeg: Float): Horizon =
        Horizon(FloatArray(AZIMUTHS) { lowerDeg }, FloatArray(AZIMUTHS) { upperDeg })

    // --- the horizon at rest (INFO-2) -----------------------------------------------------------------------

    @Test
    fun nothingIsComputedBeforeTheAppIsInFront() {
        build()
        overrides.stateHorizon(INTERLAKEN, complete(0.0))
        camera.rest()
        settle()
        assertEquals(0, horizonsStarted())
        assertTrue("only the sun follows", point.sun.value!!.elevationDeg > 0)
        assertTrue(point.steps.value.isEmpty())
        assertEquals(StepState.NOT_COMPUTED, point.state.value)
    }

    @Test
    fun onAPlainTheStateIsSunAndTheDayHasPeriodsFromOneHorizonComputation() {
        build()
        overrides.stateHorizon(INTERLAKEN, complete(0.0))
        point.onForeground()
        settle()
        assertEquals(1, horizonsStarted())
        assertEquals(StepState.SUN, point.state.value)
        val periods = point.periods.value!!.list!!
        assertEquals(1, periods.size)
        assertTrue(periods[0].first < NOON && NOON < periods[0].last)
        assertEquals(StepState.NIGHT, stepAt(2))
        assertEquals(StepState.SUN, stepAt(12))
        assertFalse(point.steps.value.any { it == StepState.SHADE || it == StepState.UNKNOWN || it == StepState.NOT_COMPUTED })
        assertEquals(288, point.steps.value.size)
        assertNotNull(point.horizon.value)
        assertTrue(http.sent.isEmpty())
    }

    @Test
    fun behindAHighHorizonTheStateIsShadeAndThereIsNoPeriod() {
        build()
        overrides.stateHorizon(INTERLAKEN, complete(80.0))
        point.onForeground()
        settle()
        assertEquals(StepState.SHADE, point.state.value)
        assertEquals(Periods(emptyList()), point.periods.value)
        assertEquals(StepState.SHADE, stepAt(12))
        assertEquals(StepState.NIGHT, stepAt(2))
        assertFalse(point.steps.value.contains(StepState.SUN))
    }

    @Test
    fun betweenTheBoundsOfAnIncompleteHorizonTheStateAndThePeriodsAreUnknown() {
        build()
        overrides.stateHorizon(INTERLAKEN, bounded(-1f, 80f))
        point.onForeground()
        settle()
        assertEquals(StepState.UNKNOWN, point.state.value)
        assertEquals(Periods(null), point.periods.value)
        assertEquals(StepState.UNKNOWN, stepAt(12))
        assertEquals(StepState.NIGHT, stepAt(2))
    }

    @Test
    fun nightIsKnownAtOnceWhileTheHorizonWaitsForItsTiles() {
        build()
        point.onForeground()
        // No tile is answered: the jobs wait, and the night of each step is already known.
        assertEquals(StepState.NIGHT, stepAt(2))
        assertEquals(StepState.NOT_COMPUTED, stepAt(12))
        assertEquals(StepState.NOT_COMPUTED, point.state.value)
        assertNull(point.periods.value)
        runMainUntil { http.sent.isNotEmpty() }
        assertTrue(compute.running().containsAll(listOf("point: horizon", "point: sun direction")))
        selection.select(NIGHT_TIME)
        assertEquals(StepState.NIGHT, point.state.value)
        val percent = progressPercent(point.steps.value)
        assertTrue("$percent", percent in 1..99)
    }

    @Test
    fun withOneComputeThreadTheSunsDirectionIsTracedBeforeTheWholeHorizon() {
        // Two cores: one compute thread, so the jobs run one after the other (the emulator's
        // profile). Queued behind the whole horizon, the badge would wait for all of its tiles.
        build(cores = 2)
        assertEquals(1, compute.threads)
        point.onForeground()
        runMainUntil { http.sent.isNotEmpty() }
        assertEquals(listOf("point: sun direction"), compute.running())
        assertEquals(listOf("point: horizon"), compute.waiting())
        answerAll(200, 50)
        assertEquals(StepState.SUN, point.state.value)
        assertTrue(point.horizon.value!!.complete)
    }

    @Test
    fun onFlatTerrainTheHorizonComesFromTheTilesAndTheStateIsSun() {
        build()
        point.onForeground()
        answerAll(200, 50)
        assertEquals(1, horizonsStarted())
        assertEquals(StepState.SUN, point.state.value)
        assertEquals(1, point.periods.value!!.list!!.size)
        assertTrue(point.horizon.value!!.complete)
        assertEquals(0, point.steps.value.count { it == StepState.NOT_COMPUTED })
    }

    @Test
    fun withoutTerrainTheNightIsNightAndTheRestUnknown() {
        build()
        point.onForeground()
        answerAll(500)
        assertEquals(StepState.UNKNOWN, point.state.value)
        assertEquals(Periods(null), point.periods.value)
        assertEquals(StepState.NIGHT, stepAt(2))
        assertEquals(StepState.UNKNOWN, stepAt(12))
        assertEquals(100, progressPercent(point.steps.value))
    }

    // --- a move, a zoom, a date, a time ---------------------------------------------------------------------

    @Test
    fun aMoveLoadsTheHeadlineAndBadgeKeepsTheStripAndARestComputesTheNewLocation() {
        build()
        overrides.stateHorizon(INTERLAKEN, complete(80.0))
        overrides.stateHorizon(EAST, complete(0.0))
        point.onForeground()
        settle()
        val strip = point.steps.value
        camera.move(LatLon(46.6863, 7.87))
        assertNull(point.periods.value)
        assertEquals(StepState.NOT_COMPUTED, point.state.value)
        assertSame(strip, point.steps.value)
        assertNull(point.horizon.value)
        camera.move(EAST)
        settle()
        assertEquals("nothing is computed before the rest", 1, horizonsStarted())
        assertSame(strip, point.steps.value)
        camera.rest(EAST)
        settle()
        assertEquals(2, horizonsStarted())
        assertEquals(StepState.SUN, point.state.value)
        assertEquals(StepState.SUN, stepAt(12))
        assertEquals(1, point.periods.value!!.list!!.size)
    }

    @Test
    fun aZoomAloneComputesNothingAgain() {
        build()
        overrides.stateHorizon(INTERLAKEN, complete(0.0))
        point.onForeground()
        settle()
        val periods = point.periods.value
        camera.move(INTERLAKEN, zoom = 12.5)
        assertEquals(periods, point.periods.value)
        camera.rest(LatLon(INTERLAKEN.lat + 1e-9, INTERLAKEN.lon - 1e-9), zoom = 13.0)
        settle()
        assertEquals(1, horizonsStarted())
        assertEquals(periods, point.periods.value)
        assertEquals(StepState.SUN, point.state.value)
    }

    @Test
    fun aChangeOfDateKeepsThePeriodsUntilTheNewDaysAreReadyWithoutANewHorizon() {
        build()
        overrides.stateHorizon(INTERLAKEN, complete(0.0))
        point.onForeground()
        settle()
        val december = point.periods.value!!
        selection.select(JUNE_NOON)
        assertEquals("a change of date never shows loading", december, point.periods.value)
        assertEquals(StepState.NIGHT, stepAt(0))
        settle()
        val june = point.periods.value!!.list!!.single()
        assertTrue(june.last - june.first > december.list!!.single().let { it.last - it.first })
        assertEquals(1, horizonsStarted())
        assertEquals(StepState.SUN, stepAt(6))
    }

    @Test
    fun aChangeOfTimeAloneChangesOnlyTheStateAndTheSun() {
        build()
        overrides.stateHorizon(INTERLAKEN, complete(0.0))
        point.onForeground()
        settle()
        val periods = point.periods.value
        val steps = point.steps.value
        val noonSun = point.sun.value!!
        selection.select(NIGHT_TIME)
        assertEquals(StepState.NIGHT, point.state.value)
        assertTrue(point.sun.value!!.elevationDeg < 0 && noonSun.elevationDeg > 0)
        settle()
        assertEquals(periods, point.periods.value)
        assertSame(steps, point.steps.value)
        assertEquals(1, horizonsStarted())
    }

    @Test
    fun onOneComputeThreadTheSunsDirectionGivesTheBadgeBeforeTheWholeHorizon() {
        // Two cores: one compute thread, which a job holds while it waits for its tiles. The trace in
        // the sun's direction is queued first, so the badge does not wait for the whole horizon (decision 17).
        build(cores = 2)
        assertEquals(1, compute.threads)
        point.onForeground()
        var stateBeforeHorizon = false
        runMainUntil {
            for (exchange in http.open()) {
                if (exchange in answered) continue
                answered += exchange
                exchange.answer(200, emptyMap(), demBody(50))
            }
            if (point.state.value != StepState.NOT_COMPUTED && point.horizon.value == null) stateBeforeHorizon = true
            point.horizon.value != null
        }
        settle()
        assertTrue("the badge's state came before the whole horizon", stateBeforeHorizon)
        assertEquals(StepState.SUN, point.state.value)
    }

    // --- a day without daylight (decision 18) ---------------------------------------------------------------

    @Test
    fun inThePolarNightEveryStepIsNightAtOnceAndNoHorizonIsComputed() {
        build(SVALBARD, POLAR_NOON, OSLO)
        point.onForeground()
        assertTrue(point.steps.value.all { it == StepState.NIGHT })
        assertEquals(100, progressPercent(point.steps.value))
        assertEquals(StepState.NIGHT, point.state.value)
        settle()
        assertEquals(Periods(emptyList()), point.periods.value)
        assertEquals(0, horizonsStarted())
        assertTrue(http.sent.isEmpty())
    }

    @Test
    fun inThePolarNightAStatedSunStillGetsItsStateFromItsDirection() {
        // 85.04° N in December: every step is night, so no whole horizon is computed (decision 18),
        // but a stated sun is up (step 202): its direction is traced alone. Towards the pole the
        // elevation is unknown past EARTH-2's limit, so that direction is incomplete; towards the
        // south the plain gives sun.
        build(NEAR_LIMIT, POLAR_NOON, OSLO)
        overrides.sun = SunPosition(0.0, 10.0)
        point.onForeground()
        answerAll(200, 500)
        assertTrue(point.steps.value.all { it == StepState.NIGHT })
        assertEquals(StepState.UNKNOWN, point.state.value)
        overrides.sun = SunPosition(180.0, 10.0)
        selection.select(POLAR_NOON + 5 * MINUTE_MS)
        answerAll(200, 500)
        assertEquals(StepState.SUN, point.state.value)
        assertEquals("no whole horizon on a day without daylight", 0, horizonsStarted())
    }

    @Test
    fun inTheMidnightSunEveryStepWaitsForTheHorizon() {
        build(SVALBARD, MIDSUMMER_NOON, OSLO)
        point.onForeground()
        assertTrue(point.steps.value.all { it == StepState.NOT_COMPUTED })
        assertEquals(0, progressPercent(point.steps.value))
    }

    // --- a stated sun (step 202) ----------------------------------------------------------------------------

    @Test
    fun aStatedSunJustBelowTheEdgeIsNightAndJustAboveIsShadeBehindTheHorizon() {
        build()
        overrides.sun = SunPosition(180.0, -0.3)
        overrides.stateHorizon(INTERLAKEN, complete(-1.0))
        point.onForeground()
        settle()
        assertEquals(StepState.NIGHT, point.state.value)
        overrides.sun = SunPosition(180.0, -0.2)
        overrides.stateHorizon(INTERLAKEN, complete(80.0))
        camera.rest(EAST)
        camera.rest(INTERLAKEN)
        settle()
        assertEquals(StepState.SHADE, point.state.value)
        assertEquals(SunPosition(180.0, -0.2), point.sun.value)
        // The periods and the strip use the computed sun.
        assertEquals(StepState.NIGHT, stepAt(2))
    }

    // --- the network's return (INFO-2) ----------------------------------------------------------------------

    @Test
    fun aHorizonWithoutGroundHeightIsComputedAgainWhenTheNetworkReturns() {
        build()
        point.onForeground()
        answerAll(500)
        assertEquals(Periods(null), point.periods.value)
        assertEquals(1, horizonsStarted())
        network.set(false)
        network.set(true)
        runMainUntil { horizonsStarted() == 2 }
        assertNull("computing again shows loading", point.periods.value)
        answerAll(200, 50)
        assertEquals(2, horizonsStarted())
        assertEquals(1, point.periods.value!!.list!!.size)
        assertEquals(StepState.SUN, point.state.value)
    }

    @Test
    fun aCompleteHorizonIsNotComputedAgainWhenTheNetworkReturns() {
        build()
        overrides.stateHorizon(INTERLAKEN, complete(0.0))
        point.onForeground()
        settle()
        network.set(false)
        network.set(true)
        settle()
        assertEquals(1, horizonsStarted())
    }

    @Test
    fun anIncompleteHorizonIsComputedAgainWhenTheNetworkReturns() {
        build()
        overrides.stateHorizon(INTERLAKEN, bounded(-1f, 80f))
        point.onForeground()
        settle()
        network.set(false)
        network.set(true)
        settle()
        assertEquals(2, horizonsStarted())
        assertEquals(StepState.UNKNOWN, point.state.value)
    }

    // --- the strip's steps (INFO-6) -------------------------------------------------------------------------

    @Test
    fun theStripTakesTheStatesOfItsStepsWithNightWinningOverTheOverlay() {
        build()
        overrides.stateHorizon(INTERLAKEN, complete(80.0))
        point.onForeground()
        settle()
        val day = selection.day.value
        val halfHours = steps(day, 30)
        val own = point.stripStates(day, halfHours)
        assertEquals(48, own.size)
        assertEquals(StepState.NIGHT, own[4])
        assertEquals(StepState.SHADE, own[24])
        point.followOverlay { d, starts -> if (d == day) List(starts.size) { StepState.SUN } else null }
        val withOverlay = point.stripStates(day, halfHours)
        assertEquals(StepState.NIGHT, withOverlay[4])
        assertEquals(StepState.SUN, withOverlay[24])
        point.followOverlay { _, _ -> listOf(StepState.SUN) }
        assertEquals("an overlay of other steps is not used", own, point.stripStates(day, halfHours))
        point.followOverlay(null)
        val otherDay = dayOf(JUNE_NOON, ZURICH)
        assertTrue(point.stripStates(otherDay, steps(otherDay, 5)).all { it == StepState.NOT_COMPUTED })
    }

    @Test
    fun theProgressIsTheShareOfReadyStepsRoundedDown() {
        val states = List(48) { if (it <= 16 || it >= 34) StepState.NIGHT else StepState.NOT_COMPUTED }
        assertEquals(64, progressPercent(states))
        assertEquals(0, progressPercent(emptyList()))
        assertEquals(100, progressPercent(listOf(StepState.UNKNOWN, StepState.SHADE)))
        assertEquals(99, progressPercent(List(199) { StepState.SUN } + StepState.NOT_COMPUTED))
    }

    @Test
    fun nothingIsDeliveredAfterClose() {
        build()
        point.onForeground()
        runMainUntil { http.sent.isNotEmpty() }
        point.close()
        answerAll(200, 50)
        assertEquals(StepState.NOT_COMPUTED, point.state.value)
        assertNull(point.periods.value)
    }

    private companion object {
        val INTERLAKEN = LatLon(46.6863, 7.8632)
        val EAST = LatLon(46.6863, 7.95)
        val SVALBARD = LatLon(78.2232, 15.6267)

        /** About 1.2 km south of the map's limit (EARTH-2). */
        val NEAR_LIMIT = LatLon(85.04, 10.0)
        val ZURICH: ZoneId = ZoneId.of("Europe/Zurich")
        val OSLO: ZoneId = ZoneId.of("Europe/Oslo")

        /** 2025-12-21 12:00 in Zurich. */
        const val NOON = 1_766_314_800_000L

        /** 2025-12-21 02:00 in Zurich. */
        const val NIGHT_TIME = NOON - 10 * 3_600_000L

        /** 2025-06-21 12:00 in Zurich. */
        const val JUNE_NOON = 1_750_500_000_000L

        /** 2025-12-21 12:00 in Oslo. */
        const val POLAR_NOON = NOON

        /** 2025-06-21 12:00 in Oslo. */
        const val MIDSUMMER_NOON = JUNE_NOON
    }
}
