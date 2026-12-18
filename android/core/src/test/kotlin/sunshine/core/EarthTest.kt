package sunshine.core

import kotlin.math.PI
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class EarthTest {
    private val interlaken = LatLon(46.6863, 7.8632)

    @Test
    fun latitudesBeyondTheLimitMoveToIt() {
        // EARTH-2: a centre beyond ±85.0511287798° moves to the nearest valid latitude.
        assertEquals(MAX_LATITUDE, clampLatitude(89.0), 0.0)
        assertEquals(-MAX_LATITUDE, clampLatitude(-90.0), 0.0)
        assertEquals(46.6863, clampLatitude(46.6863), 0.0)
        assertEquals(MAX_LATITUDE, clampLatitude(MAX_LATITUDE), 0.0)
        assertTrue(clampLatitude(Double.NaN).isNaN())
    }

    @Test
    fun theWorldIs512PtWideAtZoom0() {
        // EARTH-4: 512 · 2^z pt.
        assertEquals(512.0, worldSizePt(0.0), 0.0)
        assertEquals(512.0 * 4096.0, worldSizePt(12.0), 0.0)
        assertEquals(512.0 * Math.pow(2.0, 12.5), worldSizePt(12.5), 1e-6)
    }

    @Test
    fun onePtCoversTheGroundOfEarth4() {
        // EARTH-4: 2π · R · cos φ / (512 · 2^z); at the equator and zoom 0, 78 181.6 m.
        assertEquals(2.0 * PI * 6_371_000.0 / 512.0, metresPerPt(0.0, 0.0), 1e-6)
        // ref-57: Lauterbrunnen at zoom 12, 13.1 m per pt, 400 pt are 5.2466 km.
        val m = metresPerPt(46.5935, 12.0)
        assertEquals(13.1166, m, 0.0001)
        assertEquals(5.2466, 400 * m / 1000.0, 0.0001)
    }

    @Test
    fun webMercatorRoundTrips() {
        val w = toWorld(LatLon(0.0, 0.0), 0.0)
        assertEquals(256.0, w[0], 1e-9)
        assertEquals(256.0, w[1], 1e-9)
        for (p in listOf(interlaken, LatLon(-33.9, 151.2), LatLon(84.9, -179.9), LatLon(-84.9, 179.0))) {
            for (zoom in listOf(5.0, 12.0, 16.7)) {
                val xy = toWorld(p, zoom)
                val back = fromWorld(xy[0], xy[1], zoom)
                assertEquals(p.lat, back.lat, 1e-9)
                assertEquals(p.lon, back.lon, 1e-9)
            }
        }
    }

    @Test
    fun theWorldEndsAtTheLimit() {
        // EARTH-2: the world's top edge is the limit; the literal lies 6.6e-12° below atan(sinh π).
        val top = toWorld(LatLon(MAX_LATITUDE, 0.0), 10.0)
        assertEquals(0.0, top[1], 1e-6)
        assertEquals(top[1], toWorld(LatLon(89.9, 0.0), 10.0)[1], 0.0)
        assertEquals(worldSizePt(10.0), toWorld(LatLon(-90.0, 0.0), 10.0)[1], 1e-6)
        assertEquals(MAX_LATITUDE, fromWorld(0.0, -500.0, 10.0).lat, 0.0)
        assertEquals(-MAX_LATITUDE, fromWorld(0.0, worldSizePt(10.0) + 1.0, 10.0).lat, 0.0)
    }

    @Test
    fun longitudesWrapAcrossTheDateLine() {
        val size = worldSizePt(3.0)
        assertEquals(-180.0, fromWorld(size, size / 2, 3.0).lon, 1e-9)
        assertEquals(-179.0, fromWorld(size + size / 360.0, size / 2, 3.0).lon, 1e-9)
        assertEquals(179.0, fromWorld(-size / 360.0, size / 2, 3.0).lon, 1e-9)
        assertEquals(-180.0, normalizeLongitude(180.0), 0.0)
        assertEquals(170.0, normalizeLongitude(-190.0), 1e-12)
        assertEquals(-170.0, normalizeLongitude(550.0), 1e-12)
        assertEquals(7.8632, normalizeLongitude(7.8632), 0.0)
    }

    @Test
    fun theMapZoomRunsFrom5To17() {
        // EARTH-4: fractional zooms are kept.
        assertEquals(5.0, clampZoom(4.2), 0.0)
        assertEquals(17.0, clampZoom(18.5), 0.0)
        assertEquals(12.37, clampZoom(12.37), 0.0)
        assertEquals(5.0, clampZoom(5.0), 0.0)
        assertEquals(17.0, clampZoom(17.0), 0.0)
        assertTrue(clampZoom(Double.NaN).isNaN())
    }

    @Test
    fun tileZoomRoundsHalfUpAndStopsAt17() {
        // EARTH-4 and its scenarios: 12 → 13, 12.4 → 13, 12.5 → 14, 16.5 → 17, 17 → 17.
        assertEquals(13, tileZoom(12.0))
        assertEquals(13, tileZoom(12.4))
        assertEquals(14, tileZoom(12.5))
        assertEquals(17, tileZoom(16.5))
        assertEquals(17, tileZoom(17.0))
        assertEquals(6, tileZoom(5.0))
        assertEquals(6, tileZoom(5.49))
    }

    @Test
    fun demPixelCentresLieAtWholeCoordinates() {
        // TERR-1: x = (λ + 180) / 360 · N − 0.5, y as Web Mercator · N − 0.5.
        val origin = demPixel(LatLon(0.0, 0.0), 0)
        assertEquals(255.5, origin[0], 1e-9)
        assertEquals(255.5, origin[1], 1e-9)
        assertEquals(-0.5, demPixel(LatLon(0.0, -180.0), 12)[0], 1e-9)
        val p = demPixel(interlaken, 12)
        val w = toWorld(interlaken, 12.0)
        assertEquals(w[0] - 0.5, p[0], 1e-6)
        assertEquals(w[1] - 0.5, p[1], 1e-6)
        // Past the limit the position is taken as it is: above the world.
        assertTrue(demPixel(LatLon(86.0, 0.0), 10)[1] < -0.5)
    }

    @Test
    fun distancesFollowGreatCircles() {
        // ref-80: Interlaken to the Eiger and to Eigerstrasse.
        assertEquals(16_249.0, distanceM(interlaken, LatLon(46.57763, 8.00547)), 1.0)
        assertEquals(1_497.0, distanceM(interlaken, LatLon(46.68377, 7.84393)), 1.0)
        // One degree of the equator, across the date line.
        assertEquals(2 * PI * 6_371_000.0 / 360.0, distanceM(LatLon(0.0, 179.5), LatLon(0.0, -179.5)), 1e-6)
        // Antipodes and the poles.
        assertEquals(PI * 6_371_000.0, distanceM(LatLon(0.0, 0.0), LatLon(0.0, 180.0)), 1e-6)
        assertEquals(PI * 6_371_000.0, distanceM(LatLon(90.0, 0.0), LatLon(-90.0, 0.0)), 1e-6)
        assertEquals(0.0, distanceM(interlaken, interlaken), 0.0)
    }

    @Test
    fun bearingsAreClockwiseFromNorth() {
        assertEquals(0.0, bearingDeg(LatLon(0.0, 0.0), LatLon(1.0, 0.0)), 1e-9)
        assertEquals(90.0, bearingDeg(LatLon(0.0, 0.0), LatLon(0.0, 1.0)), 1e-9)
        assertEquals(180.0, bearingDeg(LatLon(0.0, 0.0), LatLon(-1.0, 0.0)), 1e-9)
        assertEquals(270.0, bearingDeg(LatLon(0.0, 0.0), LatLon(0.0, -1.0)), 1e-9)
        // Across the date line the shorter way is east.
        assertEquals(90.0, bearingDeg(LatLon(0.0, 179.5), LatLon(0.0, -179.5)), 1e-9)
        val b = bearingDeg(interlaken, LatLon(46.57763, 8.00547))
        assertTrue(b > 90.0 && b < 180.0)
    }

    @Test
    fun destinationIsTheInverseOfDistanceAndBearing() {
        for (bearing in listOf(0.0, 45.0, 137.5, 180.0, 271.0, 359.9)) {
            for (d in listOf(5.0, 1_500.0, 25_000.0, 150_000.0)) {
                val q = destination(interlaken, bearing, d)
                assertEquals(d, distanceM(interlaken, q), 1e-6)
                assertEquals(bearing, bearingDeg(interlaken, q), 1e-6)
            }
        }
        // Across the date line the longitude comes back into −180 to 180.
        val east = destination(LatLon(10.0, 179.9), 90.0, 50_000.0)
        assertTrue(east.lon < -179.0 && east.lon > -180.0)
        // Over the pole.
        val over = destination(LatLon(89.9, 0.0), 0.0, 50_000.0)
        assertEquals(180.0, Math.abs(over.lon), 1e-6)
        assertTrue(over.lat < 89.9)
    }

    @Test
    fun wgs84ToLv95GivesSwisstoposExamples() {
        // ref-72: swisstopo's worked example, 46°02′38.87″ N, 8°43′49.79″ E.
        val example = wgs84ToLv95(LatLon(46.0 + 2.0 / 60.0 + 38.87 / 3600.0, 8.0 + 43.0 / 60.0 + 49.79 / 3600.0))
        assertEquals(2_699_999.76, example[0], 0.01)
        assertEquals(1_099_999.97, example[1], 0.01)
        // ref-73: Interlaken.
        val il = wgs84ToLv95(interlaken)
        assertEquals(2_632_479.47, il[0], 0.01)
        assertEquals(1_170_652.02, il[1], 0.01)
    }

    @Test
    fun lv95ToWgs84GivesSwisstoposReferencePoint() {
        // ref-74 and ref-75.
        val ref = lv95ToWgs84(2_700_000.0, 1_100_000.0)
        assertEquals(46.04413, ref.lat, 0.00002)
        assertEquals(8.73050, ref.lon, 0.00002)
        val il = lv95ToWgs84(2_632_479.0, 1_170_652.0)
        assertEquals(46.6863, il.lat, 0.00002)
        assertEquals(7.8632, il.lon, 0.00002)
        // A round trip of whole metres moves a point by less than 1 m (spec/notes.md).
        val back = wgs84ToLv95(il)
        assertEquals(2_632_479.0, back[0], 1.0)
        assertEquals(1_170_652.0, back[1], 1.0)
    }

    @Test
    fun lv95IsDefinedInsideItsAreaBoundsIncluded() {
        // ref-76.
        for (p in listOf(LatLon(45.81, 8.0), LatLon(47.81, 8.0), LatLon(46.8, 5.95), LatLon(46.8, 10.50), interlaken)) {
            assertTrue("$p", inLv95Area(p))
        }
        val outside = listOf(
            LatLon(45.8099, 8.0),
            LatLon(47.8101, 8.0),
            LatLon(46.8, 5.9499),
            LatLon(46.8, 10.5001),
            LatLon(47.4211, 10.9853)
        )
        for (p in outside) {
            assertFalse("$p", inLv95Area(p))
        }
    }

    @Test
    fun anglesNormaliseInto0To360() {
        assertEquals(0.0, normalizeDegrees(360.0), 0.0)
        assertEquals(359.0, normalizeDegrees(-1.0), 1e-12)
        assertEquals(10.0, normalizeDegrees(730.0), 1e-12)
        assertEquals(0.0, normalizeDegrees(-0.0), 0.0)
        assertTrue(normalizeDegrees(-1e-20) < 360.0)
    }
}
