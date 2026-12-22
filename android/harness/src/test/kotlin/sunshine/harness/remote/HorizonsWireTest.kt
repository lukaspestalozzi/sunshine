package sunshine.harness.remote

import android.os.Bundle
import android.os.Parcel
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import sunshine.harness.geo.Position
import sunshine.harness.world.Horizons

/** What the world states about horizons and the sun, through a `Parcel` (design-stages-2-3.md R8, step 3a.4). */
@RunWith(RobolectricTestRunner::class)
class HorizonsWireTest {
    private fun through(horizons: Horizons): Horizons {
        val parcel = Parcel.obtain()
        try {
            parcel.writeBundle(Bundle().apply { HorizonsWire.write(this, horizons) })
            parcel.setDataPosition(0)
            return HorizonsWire.read(parcel.readBundle(javaClass.classLoader)!!)
        } finally {
            parcel.recycle()
        }
    }

    @Test
    fun profilesKeepTheirOrderPositionsAndBothBounds() {
        val horizons = Horizons()
        val partial = Horizons.fromTable(
            listOf(listOf("azimuths", "angle", "upper"), listOf("0°–359.75°", "2°", ""), listOf("80°–100°", "1°", "5°"))
        )
        horizons.state(Position(46.5, 7.9, "Eiger"), partial)
        horizons.state(Position(-10.25, 170.0), Horizons.complete(-3.0))
        horizons.stateSun(400.0, 12.5)

        val read = through(horizons)

        assertEquals(horizons.stated().map { it.first }, read.stated().map { it.first })
        for ((a, b) in horizons.stated().zip(read.stated())) {
            assertTrue(a.second.lowerDeg.contentEquals(b.second.lowerDeg))
            assertTrue(a.second.upperDeg.contentEquals(b.second.upperDeg))
        }
        assertEquals(horizons.sun, read.sun)
    }

    @Test
    fun nothingStatedStaysNothing() {
        val read = through(Horizons())
        assertTrue(read.isEmpty())
        assertNull(read.sun)
    }
}
