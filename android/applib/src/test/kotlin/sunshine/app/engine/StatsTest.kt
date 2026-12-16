package sunshine.app.engine

import android.os.Handler
import android.os.Looper
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import sunshine.app.data.TileSource
import sunshine.app.platform.RealTasks
import sunshine.app.platform.Stopwatch
import sunshine.core.Cancel
import sunshine.core.TileAnswer
import sunshine.core.TileKey
import sunshine.core.TileLoader

/** The debug box's numbers (CFG-4): a meter's whole and its part in the loader, the latest of each work, the hook's records, the text. */
@RunWith(RobolectricTestRunner::class)
class StatsTest {
    private val tasks = RealTasks(2, Handler(Looper.getMainLooper()))
    private val hook = EngineHook()
    private val stats = Stats(EnginePlatform(tasks, hook = hook))

    @After
    fun shutDown() {
        tasks.shutdown()
    }

    /** A stopwatch that the test moves. */
    private class Hand : Stopwatch {
        var nanos = 0L

        override fun elapsedNanos(): Long = nanos
    }

    @Test
    fun aMeterSplitsTheWholeFromThePartSpentInTheLoader() {
        val hand = Hand()
        val key = TileKey(12, 2137, 1445)
        val loader = TileLoader { keys, _ ->
            hand.nanos += 700
            keys.associateWith { TileAnswer.NotPublished }
        }
        val meter = Meter(hand, loader)
        hand.nanos += 100
        assertEquals(mapOf(key to TileAnswer.NotPublished), meter.load(listOf(key), Cancel { false }))
        hand.nanos += 50
        meter.load(listOf(key), Cancel { false })
        hand.nanos += 25
        assertEquals(Duration(totalNanos = 1575, tilesNanos = 1400), meter.duration())
        assertEquals(175, meter.duration().workNanos)
        assertEquals(1400, meter.tilesNanos())
    }

    @Test
    fun theLoadersTimeCountsAlsoWhenItThrows() {
        val hand = Hand()
        val meter = Meter(hand) { _, _ ->
            hand.nanos += 300
            throw IllegalStateException("closed")
        }
        try {
            meter.load(emptyList(), Cancel { false })
        } catch (e: IllegalStateException) {
            assertEquals("closed", e.message)
        }
        assertEquals(300, meter.tilesNanos())
    }

    @Test
    fun aRecordIsTheLatestOfItsWorkAndGoesToTheHook() {
        assertNull(stats.horizon.value)
        assertNull(stats.horizonTiles.value)
        val tiles = mapOf(TileSource.NETWORK to 3, TileSource.STORAGE to 0, TileSource.MEMORY to 40, TileSource.UNAVAILABLE to 1)
        stats.record(Measured.HORIZON, Duration(120_000_000, 20_000_000), tiles)
        stats.record(Measured.OVERLAY, Duration(300_000_000))
        stats.record(Measured.HORIZON, Duration(90_000_000, 0))
        assertEquals(Duration(90_000_000, 0), stats.horizon.value)
        assertEquals("tiles are kept until a record gives new ones", tiles, stats.horizonTiles.value)
        assertEquals(Duration(300_000_000), stats.overlay.value)
        assertNull(stats.overlayTiles.value)
        assertNull(stats.periods.value)
        assertNull(stats.wholeDay.value)
        assertEquals(
            listOf(
                "horizon" to 120_000_000L,
                "horizon: tiles" to 20_000_000L,
                "overlay" to 300_000_000L,
                "overlay: tiles" to 0L,
                "horizon" to 90_000_000L,
                "horizon: tiles" to 0L
            ),
            hook.measured
        )
    }

    @Test
    fun aMeterFromStatsRunsOnThePlatformsStopwatch() {
        val meter = stats.meter { keys, _ -> keys.associateWith { TileAnswer.Unavailable } }
        meter.load(listOf(TileKey(10, 1, 1)), Cancel { false })
        val d = meter.duration()
        assertTrue(d.totalNanos >= d.tilesNanos)
        assertTrue(d.tilesNanos >= 0)
    }

    @Test
    fun durationsAreShownInWholeMillisecondsAndTenthsBelowTen() {
        assertEquals("0.0", millisText(0))
        assertEquals("0.1", millisText(50_000))
        assertEquals("9.4", millisText(9_440_000))
        assertEquals("10", millisText(9_960_000))
        assertEquals("12", millisText(12_400_000))
        assertEquals("13", millisText(12_500_000))
        assertEquals("1234", millisText(1_234_000_000))
    }
}
