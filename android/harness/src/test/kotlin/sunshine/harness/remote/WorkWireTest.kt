package sunshine.harness.remote

import android.os.Bundle
import android.os.Parcel
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import sunshine.app.data.Resolution
import sunshine.app.engine.TimedView
import sunshine.app.engine.Work
import sunshine.app.engine.WorkRun
import sunshine.core.LatLon
import sunshine.core.TileKey

/** The timing steps' works through a `Parcel` (change emulator-driver 4.8): the start, the end, and their numbers. */
@RunWith(RobolectricTestRunner::class)
class WorkWireTest {
    private fun through(bundle: Bundle): Bundle {
        val parcel = Parcel.obtain()
        try {
            parcel.writeBundle(bundle)
            parcel.setDataPosition(0)
            return parcel.readBundle(javaClass.classLoader)!!
        } finally {
            parcel.recycle()
        }
    }

    @Test
    fun aStartCarriesTheWorkAndEveryPartOfTheTimedView() {
        val view = TimedView(402.0, 874.0, 11.5, LatLon(46.59, 7.91), 1_752_000_000_123L, Resolution.DETAILED)
        val read = WorkWire.readStart(through(Bundle().apply { WorkWire.writeStart(this, 7L, Work.DAY_AFTER_PAN, view) }))
        assertEquals(Triple(7L, Work.DAY_AFTER_PAN, view), read)
    }

    @Test
    fun anEndCarriesTheRunOrTheFailuresMessage() {
        val tiles = setOf(TileKey(12, 2134, 1446), TileKey(12, 2135, 1446))
        val (id, ok) = WorkWire.readDone(
            through(
                Bundle().apply {
                    WorkWire.writeDone(this, 3L, Result.success(WorkRun(1_234_567L, tiles)))
                }
            )
        )
        assertEquals(3L, id)
        assertEquals(1_234_567L, ok.getOrThrow().nanos)
        assertEquals(tiles, ok.getOrThrow().tilesRead)
        val (_, failed) = WorkWire.readDone(
            through(
                Bundle().apply {
                    WorkWire.writeDone(this, 4L, Result.failure(IllegalStateException("no tile")))
                }
            )
        )
        assertEquals("no tile", failed.exceptionOrNull()!!.message)
        val (_, bare) = WorkWire.readDone(through(Bundle().apply { WorkWire.writeDone(this, 5L, Result.failure(IllegalStateException())) }))
        assertEquals("java.lang.IllegalStateException", bare.exceptionOrNull()!!.message)
    }

    @Test
    fun anEndReachesItsStartOnceAndACancelledWorksEndIsDropped() {
        val runs = WorkRuns()
        val seen = ArrayList<String>()
        val a = runs.add { seen.add("a ${it.getOrThrow().nanos}") }
        val b = runs.add { seen.add("b") }
        assertTrue(runs.remove(b))
        runs.done(b, Result.success(WorkRun(1L, emptySet())))
        runs.done(a, Result.success(WorkRun(2L, emptySet())))
        runs.done(a, Result.success(WorkRun(3L, emptySet())))
        assertEquals(listOf("a 2"), seen)
        assertFalse(runs.remove(a))
    }
}
