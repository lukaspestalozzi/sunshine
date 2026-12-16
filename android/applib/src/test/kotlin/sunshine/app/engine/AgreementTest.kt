package sunshine.app.engine

import android.content.Context
import android.os.Handler
import android.os.Looper
import androidx.compose.runtime.snapshots.Snapshot
import androidx.test.core.app.ApplicationProvider
import java.time.ZoneId
import java.time.ZonedDateTime
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import sunshine.app.data.Connectivity
import sunshine.app.data.DebugSwitches
import sunshine.app.data.ElevationStore
import sunshine.app.data.FakeClock
import sunshine.app.data.FakeConnectivity
import sunshine.app.data.FakeHttp
import sunshine.app.data.Scheduler
import sunshine.app.data.Settings
import sunshine.app.data.ShadeResolution
import sunshine.app.data.TileStore
import sunshine.app.data.demBody
import sunshine.app.data.heightDecoder
import sunshine.app.platform.AndroidStorage
import sunshine.app.platform.RealTasks
import sunshine.app.platform.runMainFor
import sunshine.app.platform.runMainUntil
import sunshine.core.CellStates
import sunshine.core.LatLon
import sunshine.core.ViewArea
import sunshine.core.overlayGrid
import sunshine.core.sunEdge
import sunshine.core.sunPosition

/**
 * CFG-4's agreement check (OVL-4): once per shown overlay, in the background, while its switch is
 * on; at least 50 cells; the same cells for the same overlay; cells that disagree with LIGHT-1 count
 * against it.
 */
@RunWith(RobolectricTestRunner::class)
class AgreementTest {
    private val context: Context = ApplicationProvider.getApplicationContext()
    private val clock = FakeClock()
    private val tasks = RealTasks(4, Handler(Looper.getMainLooper()))
    private val http = FakeHttp(clock)
    private val platform =
        EnginePlatform(tasks, 4, clock, http, FakeConnectivity(true), AndroidStorage(context), heightDecoder, EngineHook())
    private val connectivity = Connectivity(platform)
    private val scheduler = Scheduler(platform, connectivity)
    private val tiles = TileStore(platform)
    private val elevation = ElevationStore(platform, scheduler, tiles, connectivity)
    private val compute = Compute(platform)
    private val stats = Stats(platform)
    private val settings = Settings(platform)
    private val answered = HashSet<FakeHttp.Exchange>()
    private val camera = ViewCamera(INTERLAKEN, 14.0, 64.0, 64.0)
    private val selection = TestSelection(JUNE_NOON, ZURICH)
    private val point = Point(platform, camera, selection, settings, elevation, compute, stats, Overrides())
    private val overlay = OverlayEngine(platform, camera, selection, settings, connectivity, elevation, compute, stats)
    private val agreement = Agreement(platform, overlay, point, settings, elevation, compute, stats)

    @After
    fun close() {
        agreement.close()
        overlay.close()
        compute.close()
        elevation.close()
        scheduler.close()
        tiles.close()
        connectivity.close()
        tasks.shutdown()
    }

    private fun settle() {
        runMainUntil(60_000) {
            Snapshot.sendApplyNotifications()
            for (exchange in http.open()) {
                if (answered.add(exchange)) exchange.answer(200, emptyMap(), demBody(100))
            }
            tasks.busy.count() == 0 && http.open().none { it !in answered }
        }
        runMainFor(20)
        Snapshot.sendApplyNotifications()
        runMainUntil(60_000) { tasks.busy.count() == 0 }
    }

    private fun start(agreementOn: Boolean) {
        settings.update { it.copy(shadeResolution = ShadeResolution.FAST, debug = DebugSwitches(agreement = agreementOn)) }
        overlay.onForeground()
        agreement.onForeground()
        overlay.setEnabled(true)
    }

    @Test
    fun withTheSwitchOffNothingIsChecked() {
        start(agreementOn = false)
        settle()
        assertNotNull(overlay.shown.value)
        assertNull(agreement.result.value)
    }

    @Test
    fun theShownOverlayOnAFlatPlainAgreesEverywhere() {
        start(agreementOn = true)
        settle()
        val result = agreement.result.value!!
        assertTrue("at least 50 cells", result.cells >= 50)
        assertEquals(result.cells, result.agreeing)
        assertEquals(100.0, result.percent, 1e-9)
    }

    @Test
    fun turningTheSwitchOnChecksTheShownOverlay() {
        start(agreementOn = false)
        settle()
        settings.update { it.copy(debug = DebugSwitches(agreement = true)) }
        settle()
        assertNotNull(agreement.result.value)
    }

    @Test
    fun cellsThatDisagreeCountAgainstIt() {
        start(agreementOn = false)
        settle()
        // Tiles in memory now: shade everywhere at noon on a flat plain disagrees everywhere.
        val grid = overlayGrid(ViewArea(INTERLAKEN, 14.0, 64.0, 64.0), 4)
        val sun = sunEdge(sunPosition(JUNE_NOON, INTERLAKEN))
        val shade = CellStates(grid, CellStates.pack(ByteArray(grid.cellCount) { 1 }), sun)
        var result: AgreementResult? = null
        compute.run("check", Priority.BACKGROUND, { cancel -> agreement(elevation.loader(), shade, 60, cancel) }) { result = it }
        runMainUntil(60_000) {
            for (exchange in http.open()) {
                if (answered.add(exchange)) exchange.answer(200, emptyMap(), demBody(100))
            }
            result != null
        }
        assertEquals(60, result!!.cells)
        assertEquals(0, result!!.agreeing)
        // The same cells for the same overlay.
        var again: AgreementResult? = null
        compute.run("again", Priority.BACKGROUND, { cancel -> agreement(elevation.loader(), shade, 60, cancel) }) { again = it }
        runMainUntil(60_000) { again != null }
        assertEquals(result, again)
    }

    private companion object {
        val ZURICH: ZoneId = ZoneId.of("Europe/Zurich")
        val INTERLAKEN = LatLon(46.6863, 7.8632)
        val JUNE_NOON: Long = ZonedDateTime.of(2025, 6, 21, 12, 0, 0, 0, ZURICH).toInstant().toEpochMilli()
    }
}
