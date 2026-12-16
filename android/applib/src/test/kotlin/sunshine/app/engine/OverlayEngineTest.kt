package sunshine.app.engine

import android.content.Context
import android.os.Handler
import android.os.Looper
import androidx.compose.runtime.State
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.snapshots.Snapshot
import androidx.test.core.app.ApplicationProvider
import java.time.ZoneId
import java.time.ZonedDateTime
import org.junit.After
import org.junit.Assert.assertArrayEquals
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
import sunshine.app.data.Resolution
import sunshine.app.data.Scheduler
import sunshine.app.data.Settings
import sunshine.app.data.ShadeResolution
import sunshine.app.data.TileStore
import sunshine.app.data.demBody
import sunshine.app.data.heightDecoder
import sunshine.app.platform.AndroidStorage
import sunshine.app.platform.Cancellable
import sunshine.app.platform.RealTasks
import sunshine.app.platform.runMainFor
import sunshine.app.platform.runMainUntil
import sunshine.app.testhook.ComputationKind
import sunshine.core.CELL_SHADE
import sunshine.core.Camera
import sunshine.core.Day
import sunshine.core.LatLon
import sunshine.core.StepState
import sunshine.core.TileKey
import sunshine.core.TileLoader
import sunshine.core.TileTerrain
import sunshine.core.ViewArea
import sunshine.core.dayOf
import sunshine.core.overlayGrid
import sunshine.core.steps
import sunshine.core.toWorld

/**
 * The `Sun & shade` engine (OVL-1 to OVL-9): nothing with `Off` or below zoom 11; the selected step
 * first on every thread, then the day in the background, nearest first, each step once (step 242);
 * a move, a date or a resolution stopping the work and keeping the cells; kept days shown at once;
 * unknown cells computed again when the network returns; the notice, the strip and the day state;
 * the works of STEPS 6.16. Real pools over the main looper; the network is the test's ([FakeHttp],
 * flat tiles of [heightDecoder]); a polar night (Tromsø in December) gives a day without terrain.
 */
@RunWith(RobolectricTestRunner::class)
class OverlayEngineTest {
    private val context: Context = ApplicationProvider.getApplicationContext()
    private val clock = FakeClock()
    private val tasks = RealTasks(4, Handler(Looper.getMainLooper()))
    private val http = FakeHttp(clock)
    private val network = FakeConnectivity(true)
    private val hook = EngineHook()
    private val platform = EnginePlatform(tasks, 4, clock, http, network, AndroidStorage(context), heightDecoder, hook)
    private val connectivity = Connectivity(platform)
    private val scheduler = Scheduler(platform, connectivity)
    private val tiles = TileStore(platform)
    private val elevation = ElevationStore(platform, scheduler, tiles, connectivity)
    private val compute = Compute(platform)
    private val stats = Stats(platform)
    private val settings = Settings(platform)
    private val answered = HashSet<FakeHttp.Exchange>()
    private lateinit var camera: ViewCamera
    private lateinit var selection: TestSelection
    private lateinit var overlay: OverlayEngine

    private fun build(at: LatLon, instantMs: Long, zone: ZoneId, zoom: Double = 14.0, width: Double = 64.0, height: Double = 64.0) {
        settings.update { it.copy(shadeResolution = ShadeResolution.FAST) }
        camera = ViewCamera(at, zoom, width, height)
        selection = TestSelection(instantMs, zone)
        overlay = OverlayEngine(platform, camera, selection, settings, connectivity, elevation, compute, stats)
        overlay.onForeground()
    }

    @After
    fun close() {
        if (::overlay.isInitialized) overlay.close()
        compute.close()
        elevation.close()
        scheduler.close()
        tiles.close()
        connectivity.close()
        tasks.shutdown()
    }

    // --- helpers ---------------------------------------------------------------------------------------------

    /** Runs the main thread until nothing is busy, the snapshot's changes told. */
    private fun settle(answerTiles: Int? = null) {
        runMainUntil(60_000) {
            Snapshot.sendApplyNotifications()
            if (answerTiles != null) answer { it.answer(200, emptyMap(), demBody(answerTiles)) }
            tasks.busy.count() == 0 && (answerTiles == null || http.open().none { it !in answered })
        }
        runMainFor(20)
        Snapshot.sendApplyNotifications()
        runMainUntil(60_000) { tasks.busy.count() == 0 }
    }

    private fun answer(how: (FakeHttp.Exchange) -> Unit) {
        for (exchange in http.open()) {
            if (exchange in answered) continue
            answered += exchange
            how(exchange)
        }
    }

    private fun started() = hook.events.filter { it.started && it.computation.kind == ComputationKind.SUN_AND_SHADE }

    private fun ended() = hook.events.filter { !it.started && it.computation.kind == ComputationKind.SUN_AND_SHADE }

    private fun assertNoStepStartedTwice() {
        val keys = started().map { it.computation.day to it.computation.stepMs }
        assertEquals("a step started twice: $keys", keys.size, keys.toSet().size)
    }

    // --- the toggle and the zoom ---------------------------------------------------------------------------

    @Test
    fun withOffNothingIsComputedOrRequested() {
        build(INTERLAKEN, JUNE_NOON, ZURICH)
        camera.rest()
        settle()
        assertFalse(overlay.enabled.value)
        assertTrue(started().isEmpty())
        assertTrue(http.sent.isEmpty())
        assertNull(overlay.shown.value)
        assertNull(overlay.notice.value)
        assertNull(overlay.strip.value)
        assertNull(overlay.dayState.value)
    }

    @Test
    fun belowZoomElevenNothingIsComputedAndTheNoticeAsksToZoomIn() {
        build(TROMSO, TROMSO_NOON, OSLO, zoom = 10.5)
        overlay.setEnabled(true)
        settle()
        assertEquals(OverlayTexts.ZOOM_IN, overlay.notice.value)
        assertTrue(started().isEmpty())
        assertNull(overlay.shown.value)
        assertNull(overlay.strip.value)
        camera.rest(zoom = 11.0)
        settle()
        assertNotNull(overlay.shown.value)
        assertNull(overlay.notice.value)
        // Back below 11: the overlay goes at once (the website's decision 30).
        camera.move(TROMSO, 10.9)
        assertNull(overlay.shown.value)
        assertEquals(OverlayTexts.ZOOM_IN, overlay.notice.value)
    }

    @Test
    fun offStopsAndHidesEverythingAndALaunchStartsWithOff() {
        build(TROMSO, TROMSO_NOON, OSLO)
        overlay.setEnabled(true)
        settle()
        assertNotNull(overlay.shown.value)
        overlay.setEnabled(false)
        assertNull(overlay.shown.value)
        assertNull(overlay.notice.value)
        assertNull(overlay.strip.value)
        overlay.setEnabled(true)
        overlay.launch()
        assertFalse(overlay.enabled.value)
    }

    // --- the day --------------------------------------------------------------------------------------------

    @Test
    fun aPolarNightDayIsComputedStepByStepEachOnceWithoutTerrain() {
        build(TROMSO, TROMSO_NOON, OSLO)
        overlay.setEnabled(true)
        settle()
        val n = steps(dayOf(TROMSO_NOON, OSLO), 10).size
        assertEquals(144, n)
        assertEquals(n, started().size)
        assertEquals(n, ended().count { it.finished == true })
        assertNoStepStartedTwice()
        assertTrue("no tile for a night", http.sent.isEmpty())
        val strip = overlay.strip.value!!
        assertEquals(n, strip.states.size)
        assertTrue(strip.states.all { it == StepState.NIGHT })
        assertEquals(100, strip.percent)
        val shown = overlay.shown.value!!
        assertEquals(TROMSO_NOON, shown.stepMs)
        assertEquals(shown.cells.grid.cellCount, shown.cells.count(sunshine.core.SunState.SHADE))
        assertNull(overlay.notice.value)
        val state = overlay.dayState.value!!
        assertEquals(n, state.ready)
        assertEquals(n, state.steps)
        assertEquals(Resolution.FAST, state.resolution)
        assertEquals(1, state.keptDays)
        assertNotNull("one selected step's timing", stats.overlay.value)
        assertNotNull("the whole day's timing", stats.wholeDay.value)
    }

    @Test
    fun theSelectedStepComesFirstThenTheNearestStepsLaterBeforeEarlier() {
        build(TROMSO, TROMSO_NOON, OSLO)
        overlay.setEnabled(true)
        settle()
        val order = started().map { it.computation.stepMs!! }
        val step = 10 * 60_000L
        assertEquals(TROMSO_NOON, order[0])
        assertEquals(listOf(TROMSO_NOON + step, TROMSO_NOON - step, TROMSO_NOON + 2 * step, TROMSO_NOON - 2 * step), order.subList(1, 5))
    }

    @Test
    fun aChangeOfTimeWithinTheDayShowsAReadyStepAtOnceWithoutANewComputation() {
        build(TROMSO, TROMSO_NOON, OSLO)
        overlay.setEnabled(true)
        settle()
        val before = started().size
        selection.select(TROMSO_NOON + 3 * 3_600_000L + 7 * 60_000L)
        // At once, in the listener: the nearest step's cells.
        assertEquals(TROMSO_NOON + 3 * 3_600_000L + 10 * 60_000L, overlay.shown.value!!.stepMs)
        assertNull(overlay.notice.value)
        settle()
        assertEquals(before, started().size)
    }

    @Test
    fun aKeptDayIsShownAtOnceAndNotComputedAgain() {
        build(TROMSO, TROMSO_NOON, OSLO)
        overlay.setEnabled(true)
        settle()
        val first = overlay.shown.value!!
        val count = started().size
        camera.move(TROMSO_EAST)
        camera.rest(TROMSO_EAST)
        settle()
        assertEquals(2 * count, started().size)
        assertEquals(2, overlay.dayState.value!!.keptDays)
        camera.move(TROMSO)
        camera.rest(TROMSO)
        assertSame("the kept day's cells, at once", first.cells, overlay.shown.value!!.cells)
        settle()
        assertEquals(2 * count, started().size)
        assertNoStepStartedTwice()
    }

    @Test
    fun aChangeOfResolutionComputesTheDayAgainAtItsSteps() {
        build(TROMSO, TROMSO_NOON, OSLO)
        overlay.setEnabled(true)
        settle()
        settings.update { it.copy(shadeResolution = ShadeResolution.CUSTOM, customResolution = Resolution(8, 30)) }
        settle()
        val strip = overlay.strip.value!!
        assertEquals(48, strip.states.size)
        assertEquals(100, strip.percent)
        assertEquals(Resolution(8, 30), overlay.shown.value!!.resolution)
        assertEquals(144 + 48, started().size)
    }

    @Test
    fun theDayStepsOfAPolarDayAreSunOnAFlatPlainAndTheirTilesAreRead() {
        build(INTERLAKEN, JUNE_NOON, ZURICH)
        overlay.setEnabled(true)
        settle(answerTiles = 100)
        val shown = overlay.shown.value!!
        assertEquals(JUNE_NOON, shown.stepMs)
        assertEquals("a flat plain at noon is in the sun", shown.cells.grid.cellCount, shown.cells.count(sunshine.core.SunState.SUN))
        assertTrue(http.sent.isNotEmpty())
        val strip = overlay.strip.value!!
        assertEquals(100, strip.percent)
        assertTrue(strip.states.none { it == StepState.NOT_COMPUTED || it == StepState.UNKNOWN })
        assertTrue(strip.states.contains(StepState.SUN) && strip.states.contains(StepState.NIGHT))
        assertNoStepStartedTwice()
        assertTrue(ended().none { it.computation.unknownCells })
        assertNotNull(stats.overlayTiles.value)
    }

    @Test
    fun theSelectedStepSplitOverTheThreadsGivesTheCellsOfOneThread() {
        // 400 × 850 pt at 4 pt: enough lines to split over the three threads.
        build(INTERLAKEN, JUNE_NOON - 3 * 3_600_000L, ZURICH, width = 400.0, height = 850.0)
        overlay.setEnabled(true)
        runMainUntil(60_000) {
            answer { it.answer(200, emptyMap(), demBody(100)) }
            overlay.shown.value != null
        }
        val shown = overlay.shown.value!!
        assertTrue(started().first().computation.stepMs == shown.stepMs)
        val first = ended().first { it.computation.stepMs == shown.stepMs }
        assertEquals(true, first.finished)
        assertEquals(1, started().count { it.computation.stepMs == shown.stepMs })
        assertEquals(1, ended().count { it.computation.stepMs == shown.stepMs })
        overlay.setEnabled(false)
        settle()
        // The same cells from one sweep on one thread, its tiles now in memory.
        var alone: ByteArray? = null
        compute.run("check", Priority.SELECTED, { cancel ->
            overlayCells(TileTerrain(elevation.loader()), shown.cells.grid, shown.stepMs, cancel).packed
        }) { alone = it }
        runMainUntil(60_000) {
            answer { it.answer(200, emptyMap(), demBody(100)) }
            alone != null
        }
        assertArrayEquals(alone, shown.cells.packed)
    }

    // --- the selected time first ----------------------------------------------------------------------------

    @Test
    fun theOtherStepsWaitUntilTheSelectedStepIsShown() {
        build(INTERLAKEN, JUNE_NOON, ZURICH)
        overlay.setEnabled(true)
        settle()
        runMainFor(100)
        assertEquals(1, started().size)
        assertEquals(OverlayTexts.COMPUTING, overlay.notice.value)
        assertNull(overlay.shown.value)
        val strip = overlay.strip.value!!
        assertTrue("night is known at once", strip.percent in 1..99)
        settle(answerTiles = 100)
        assertNull(overlay.notice.value)
        assertEquals(100, overlay.strip.value!!.percent)
        assertNoStepStartedTwice()
    }

    @Test
    fun aMoveCancelsTheWorkAndKeepsTheOverlayAndTheStrip() {
        build(INTERLAKEN, JUNE_NIGHT, ZURICH)
        overlay.setEnabled(true)
        // The night step at once; the background stops at the first day step, whose tiles are held.
        settle()
        val shown = overlay.shown.value!!
        val strip = overlay.strip.value!!
        val running = started().size - ended().size
        assertEquals(1, running)
        camera.move(INTERLAKEN_EAST)
        assertSame(shown, overlay.shown.value)
        assertSame(strip, overlay.strip.value)
        assertEquals(OverlayTexts.COMPUTING, overlay.notice.value)
        settle()
        assertEquals("the running step ended unfinished", 1, ended().count { it.finished == false })
        assertEquals(started().size, ended().size)
    }

    @Test
    fun aNewerSelectedTimeCancelsTheOlderOneAndTheFinalOneIsShown() {
        build(INTERLAKEN, JUNE_NOON, ZURICH)
        overlay.setEnabled(true)
        settle()
        assertEquals(1, started().size)
        selection.select(JUNE_NIGHT)
        settle()
        assertEquals(JUNE_NIGHT, overlay.shown.value!!.stepMs)
        val noon = ended().first { it.computation.stepMs == JUNE_NOON }
        assertEquals(false, noon.finished)
        assertNull(overlay.notice.value)
    }

    @Test
    fun theSelectedNightStepIsShownAtOnceWhileEveryComputeThreadWaitsForTiles() {
        // OVL-6, the final step of a tape drag: calculations whose tiles are not answered hold every
        // compute thread (in the app the crosshair's altitude, horizon and sun direction take three);
        // a night step reads no tile and does not wait for a thread.
        build(INTERLAKEN, JUNE_NOON, ZURICH)
        val loader = elevation.loader(ElevationPriority.ALTITUDE)
        val holders = List(compute.threads) { i ->
            compute.run("holder $i", Priority.SELECTED, { cancel -> loader.load(listOf(TileKey(12, 2137 + i, 1445)), cancel) }) {}
        }
        overlay.setEnabled(true)
        settle()
        assertEquals("no thread for the selected step", 0, started().size)
        assertEquals(OverlayTexts.COMPUTING, overlay.notice.value)
        selection.select(JUNE_NIGHT)
        Snapshot.sendApplyNotifications()
        assertEquals(JUNE_NIGHT, overlay.shown.value!!.stepMs)
        assertNull(overlay.notice.value)
        assertEquals(listOf(true), ended().filter { it.computation.stepMs == JUNE_NIGHT }.map { it.finished })
        settle()
        assertEquals(JUNE_NIGHT, overlay.shown.value!!.stepMs)
        assertNoStepStartedTwice()
        holders.forEach { it.cancel() }
    }

    @Test
    fun aChangeOfDateStopsTheOldDay() {
        build(INTERLAKEN, JUNE_NOON, ZURICH)
        overlay.setEnabled(true)
        settle()
        val oldDay = started().single().computation.day
        selection.select(JUNE_NOON + 86_400_000L)
        settle()
        assertEquals(false, ended().single { it.computation.day == oldDay }.finished)
        assertTrue(started().any { it.computation.day != oldDay })
    }

    // --- unknown cells and the network ----------------------------------------------------------------------

    @Test
    fun unknownCellsAreReportedAndComputedAgainWhenTheNetworkReturns() {
        build(INTERLAKEN, JUNE_NOON, ZURICH)
        overlay.setEnabled(true)
        runMainUntil(60_000) {
            answer { it.answer(500) }
            overlay.shown.value != null
        }
        val first = ended().first { it.computation.stepMs == JUNE_NOON }
        assertTrue("its end says that its cells include unknown ones", first.computation.unknownCells)
        assertNull(overlay.notice.value)
        assertEquals(StepState.UNKNOWN, overlay.strip.value!!.states[indexOf(JUNE_NOON)])
        selection.select(JUNE_NIGHT)
        settle(answerTiles = null)
        runMainUntil(60_000) {
            answer { it.answer(500) }
            Snapshot.sendApplyNotifications()
            tasks.busy.count() == 0 && http.open().none { it !in answered }
        }
        val before = started().count { it.computation.stepMs == JUNE_NOON }
        network.set(false)
        network.set(true)
        settle(answerTiles = 100)
        assertTrue("the step with unknown cells ran again", started().count { it.computation.stepMs == JUNE_NOON } > before)
        assertEquals(StepState.SUN, overlay.strip.value!!.states[indexOf(JUNE_NOON)])
    }

    private fun indexOf(stepMs: Long): Int = overlay.strip.value!!.starts.indexOf(stepMs)

    // --- the works ------------------------------------------------------------------------------------------

    @Test
    fun theWorksOfTheOverlayRunWithoutTerrainAtNight() {
        build(TROMSO, TROMSO_NOON, OSLO)
        val view = TimedView(400.0, 850.0, 12.0, TROMSO, TROMSO_NOON, Resolution.NORMAL)
        val never = sunshine.core.Cancel { false }
        val one = overlay.work(Work.OVERLAY, view, never)
        assertTrue(one.tilesRead.isEmpty())
        assertTrue("within 20 ms on the JVM: ${one.nanos}", one.nanos < 20_000_000)
        for (work in listOf(Work.FRESH_DAY, Work.DAY_AFTER_PAN, Work.FRESH_DAY_AFTER_PAN)) {
            val run = overlay.work(work, view, never)
            assertTrue(run.tilesRead.isEmpty())
            assertTrue(run.nanos > 0)
        }
        assertTrue(http.sent.isEmpty())
    }

    @Test
    fun thePannedAreaLiesHalfAViewEast() {
        val area = ViewArea(INTERLAKEN, 12.0, 400.0, 850.0)
        val panned = pannedArea(area)
        val a = toWorld(area.center, 12.0)
        val b = toWorld(panned.center, 12.0)
        assertEquals(200.0, b[0] - a[0], 1e-6)
        assertEquals(0.0, b[1] - a[1], 1e-6)
        val grid = overlayGrid(area, 2)
        val moved = overlayGrid(panned, 2)
        assertTrue(grid.sameLattice(moved))
        assertTrue(kotlin.math.abs(moved.firstColumn - grid.firstColumn - 100) <= 1)
    }

    @Test
    fun aNightStepIsAllShade() {
        val grid = overlayGrid(ViewArea(TROMSO, 12.0, 40.0, 40.0), 4)
        val cells = overlayCells(TileTerrain(TileLoader { _, _ -> emptyMap() }), grid, TROMSO_NOON, sunshine.core.Cancel { false })
        for (i in 0 until grid.cellCount) assertEquals(CELL_SHADE, cells.code(i))
    }

    private companion object {
        val ZURICH: ZoneId = ZoneId.of("Europe/Zurich")
        val OSLO: ZoneId = ZoneId.of("Europe/Oslo")
        val INTERLAKEN = LatLon(46.6863, 7.8632)
        val INTERLAKEN_EAST = LatLon(46.6863, 7.9)
        val TROMSO = LatLon(69.6492, 18.9553)
        val TROMSO_EAST = LatLon(69.6492, 19.1)
        val TROMSO_NOON: Long = ZonedDateTime.of(2025, 12, 21, 12, 0, 0, 0, OSLO).toInstant().toEpochMilli()
        val JUNE_NOON: Long = ZonedDateTime.of(2025, 6, 21, 12, 0, 0, 0, ZURICH).toInstant().toEpochMilli()
        val JUNE_NIGHT: Long = ZonedDateTime.of(2025, 6, 21, 2, 0, 0, 0, ZURICH).toInstant().toEpochMilli()
    }
}

/** A camera of a view of [width] × [height] pt that the test moves; each change tells the listeners at once. */
class ViewCamera(start: LatLon, zoom: Double, private val width: Double, private val height: Double) : CameraInput {
    private val currentCamera = mutableStateOf(Camera(start, zoom))
    private val currentRest = mutableStateOf(true)
    private val currentArea = mutableStateOf(ViewArea(start, zoom, width, height))
    private val listeners = LinkedHashMap<Any, () -> Unit>()

    override val camera: State<Camera> = currentCamera
    override val atRest: State<Boolean> = currentRest
    override val area: State<ViewArea> = currentArea

    override fun listen(listener: () -> Unit): Cancellable {
        val key = Any()
        listeners[key] = listener
        return Cancellable { listeners.remove(key) }
    }

    fun move(to: LatLon, zoom: Double = currentCamera.value.zoom) = set(to, zoom, false)

    fun rest(at: LatLon = currentCamera.value.center, zoom: Double = currentCamera.value.zoom) = set(at, zoom, true)

    private fun set(p: LatLon, zoom: Double, rest: Boolean) {
        currentCamera.value = Camera(p, zoom)
        currentArea.value = ViewArea(p, zoom, width, height)
        currentRest.value = rest
        listeners.values.toList().forEach { it() }
    }
}

/** A selected time that the test changes; each change tells the listeners at once. */
class TestSelection(instantMs: Long, private val zone: ZoneId) : SelectionInput {
    private val currentInstant = mutableStateOf(instantMs)
    private val currentDay = mutableStateOf(dayOf(instantMs, zone))
    private val listeners = ArrayList<() -> Unit>()

    override val instant: State<Long> = currentInstant
    override val day: State<Day> = currentDay

    override fun listen(listener: () -> Unit): Cancellable {
        listeners += listener
        return Cancellable { listeners -= listener }
    }

    fun select(instantMs: Long) {
        currentInstant.value = instantMs
        currentDay.value = dayOf(instantMs, zone)
        listeners.toList().forEach { it() }
    }
}
