package sunshine.app.engine

import android.content.Context
import android.os.Handler
import android.os.Looper
import androidx.compose.runtime.State
import androidx.compose.runtime.mutableStateOf
import androidx.test.core.app.ApplicationProvider
import java.time.ZoneId
import org.junit.After
import org.junit.Assert.assertEquals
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
import sunshine.app.data.TileStore
import sunshine.app.data.demBody
import sunshine.app.data.heightDecoder
import sunshine.app.platform.AndroidStorage
import sunshine.app.platform.Cancellable
import sunshine.app.platform.RealTasks
import sunshine.app.platform.runMainFor
import sunshine.app.platform.runMainUntil
import sunshine.core.Day
import sunshine.core.LatLon
import sunshine.core.TileKey
import sunshine.core.dayOf
import sunshine.core.horizonOf
import sunshine.core.tilesAt

/**
 * The works of STEPS 6.16 (design D6.3): run through the app's own code on the compute pool, timed
 * without the waits for tiles, with the tiles they read; the sun, the altitude and the horizon, and
 * the works that later packages write, which fail naming them.
 */
@RunWith(RobolectricTestRunner::class)
class WorksTest {
    private val context: Context = ApplicationProvider.getApplicationContext()
    private val clock = FakeClock()
    private val tasks = RealTasks(4, Handler(Looper.getMainLooper()))
    private val http = FakeHttp(clock)
    private val network = FakeConnectivity(true)
    private val platform = EnginePlatform(tasks, 4, clock, http, network, AndroidStorage(context), heightDecoder, EngineHook())
    private val connectivity = Connectivity(platform)
    private val scheduler = Scheduler(platform, connectivity)
    private val tiles = TileStore(platform)
    private val elevation = ElevationStore(platform, scheduler, tiles, connectivity)
    private val compute = Compute(platform)
    private val stats = Stats(platform)
    private val overrides = Overrides()
    private val camera = FakeCamera(INTERLAKEN)
    private val selection = FakeSelection(VIEW.instantMs)
    private val settings = Settings(platform)
    private val point = Point(platform, camera, selection, settings, elevation, compute, stats, overrides)
    private val overlay = OverlayEngine(platform, camera, selection, settings, connectivity, elevation, compute, stats)
    private val works = Works(platform, elevation, compute, point, overlay, overrides)

    @After
    fun close() {
        compute.close()
        elevation.close()
        scheduler.close()
        tiles.close()
        connectivity.close()
        tasks.shutdown()
    }

    private class FakeSelection(instantMs: Long) : SelectionInput {
        override val instant: State<Long> = mutableStateOf(instantMs)
        override val day: State<Day> = mutableStateOf(dayOf(instantMs, ZoneId.of("Europe/Zurich")))

        override fun listen(listener: () -> Unit): Cancellable = Cancellable {}
    }

    /** Starts [work] and runs the main thread until its result; [whileWaiting] runs each round. */
    private fun run(work: Work, view: TimedView = VIEW, whileWaiting: () -> Unit = {}): Result<WorkRun> {
        var result: Result<WorkRun>? = null
        works.start(work, view) { result = it }
        runMainUntil {
            whileWaiting()
            result != null
        }
        return result!!
    }

    private fun requests(key: TileKey) = http.sent.filter { it.url == ElevationStore.url(key) }

    @Test
    fun theSunWorkReadsNoTileAndIsTimed() {
        val run = run(Work.SUN).getOrThrow()
        assertTrue(run.nanos > 0)
        assertTrue(run.tilesRead.isEmpty())
        assertTrue(http.sent.isEmpty())
        runMainUntil { tasks.busy.count() == 0 }
    }

    @Test
    fun theAltitudeWorkReadsItsTileOnceAndIsTimedWithoutTheWait() {
        val tile = tilesAt(INTERLAKEN, 12).single()
        var answeredAt = 0L
        val cold = run(Work.ALTITUDE) {
            val open = requests(tile).firstOrNull()
            if (open != null && answeredAt == 0L) {
                // The work waits for its tile: 300 ms of real time that the measurement leaves out.
                runMainFor(300)
                answeredAt = 1
                open.answer(200, emptyMap(), demBody(77))
            }
        }.getOrThrow()
        assertEquals(setOf(tile), cold.tilesRead)
        assertTrue("the wait for the tile is left out: ${cold.nanos} ns", cold.nanos < 250_000_000)
        val warm = run(Work.ALTITUDE).getOrThrow()
        assertEquals("a warm run reads the same tile, from memory", setOf(tile), warm.tilesRead)
        assertEquals("no second request", 1, http.sent.size)
    }

    @Test
    fun theHorizonWorkUsesAStatedHorizonWithoutTerrain() {
        overrides.stateHorizon(INTERLAKEN, horizonOf(listOf(0.0 to 5.0, 180.0 to 5.0)))
        val run = run(Work.HORIZON).getOrThrow()
        assertTrue(run.tilesRead.isEmpty())
        assertTrue(http.sent.isEmpty())
    }

    @Test
    fun theHorizonWorkWithoutAGroundHeightReadsOnlyTheTilesItAsked() {
        val run = run(Work.HORIZON) {
            for (exchange in http.open()) if (!exchange.cancelled) exchange.answer(500)
        }.getOrThrow()
        val asked = http.sent.map { it.url }.toSet()
        assertTrue(run.tilesRead.isNotEmpty())
        assertEquals(asked, run.tilesRead.map { ElevationStore.url(it) }.toSet())
    }

    @Test
    fun thePeriodsWorkTimesThePeriodsFromAStatedHorizonWithoutTerrain() {
        overrides.stateHorizon(INTERLAKEN, horizonOf(listOf(0.0 to 0.0)))
        val run = run(Work.PERIODS).getOrThrow()
        assertTrue(run.nanos > 0)
        assertTrue(run.tilesRead.isEmpty())
        assertTrue(http.sent.isEmpty())
        runMainUntil { tasks.busy.count() == 0 }
    }

    @Test
    fun thePeriodsWorkReadsTheTilesOfItsHorizon() {
        val run = run(Work.PERIODS) {
            for (exchange in http.open()) if (!exchange.cancelled) exchange.answer(500)
        }.getOrThrow()
        val asked = http.sent.map { it.url }.toSet()
        assertTrue(run.tilesRead.isNotEmpty())
        assertEquals(asked, run.tilesRead.map { ElevationStore.url(it) }.toSet())
    }

    @Test
    fun theWorksOfLaterPackagesFailNamingThem() {
        val expected = mapOf(
            Work.OVERLAY to "27",
            Work.FRESH_DAY to "27",
            Work.DAY_AFTER_PAN to "27",
            Work.FRESH_DAY_AFTER_PAN to "27"
        )
        for ((work, pkg) in expected) {
            val failure = run(work).exceptionOrNull()
            assertTrue("$work: $failure", failure?.message?.contains("package $pkg") == true)
        }
    }

    @Test
    fun aCancelledRunDeliversNothing() {
        val tile = tilesAt(INTERLAKEN, 12).single()
        var result: Result<WorkRun>? = null
        val handle = works.start(Work.ALTITUDE, VIEW) { result = it }
        runMainUntil { requests(tile).isNotEmpty() }
        handle.cancel()
        requests(tile).single().let { if (!it.cancelled) it.answer(200, emptyMap(), demBody(5)) }
        runMainFor(100)
        runMainUntil { tasks.busy.count() == 0 }
        assertEquals(null, result)
    }

    private companion object {
        val INTERLAKEN = LatLon(46.6863, 7.8632)

        /** 2025-12-21 12:00 in Zurich. */
        val VIEW = TimedView(400.0, 850.0, 12.0, INTERLAKEN, 1_766_314_800_000L, Resolution.NORMAL)
    }
}
