package sunshine.harness.world

import kotlin.math.PI
import kotlin.math.asin
import kotlin.math.atan
import kotlin.math.atan2
import kotlin.math.cos
import kotlin.math.floor
import kotlin.math.round
import kotlin.math.sin
import kotlin.math.sinh
import kotlin.math.sqrt
import kotlin.math.tan
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertSame
import org.junit.Assert.assertTrue
import org.junit.Assert.fail
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.GraphicsMode
import sunshine.app.platform.PlatformDecoder
import sunshine.harness.geo.Position
import sunshine.harness.geo.TileKeyH

/**
 * The synthetic terrain of steps 20 and 21 as the app receives it (STEPS.md 4.3): each tile,
 * decoded with the app's own decoder, holds at every pixel the height at the pixel's centre
 * (TERR-1) rounded to the nearest 1/256 m, at every zoom, computed here again from the step's
 * definition (EARTH-3's sphere, the parts' precedence); a tile whose square touches a part
 * without heights is answered with HTTP 500.
 */
@RunWith(RobolectricTestRunner::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
class TerrainTilesTest {
    private val interlaken = Position(46.6863, 7.8632)
    private val header = listOf("part", "from", "to", "azimuths", "height")

    // --- The reference: the step's definition, computed here on its own --------------------------

    private val r = 6_371_000.0
    private val k = 0.13

    private fun n(z: Int) = 512.0 * (1L shl z)

    private fun lonAt(x: Double, z: Int) = (x + 0.5) / n(z) * 360.0 - 180.0

    private fun latAt(y: Double, z: Int) = Math.toDegrees(atan(sinh(PI * (1 - 2 * (y + 0.5) / n(z)))))

    private fun distance(a: Position, lat: Double, lon: Double): Double {
        val p1 = Math.toRadians(a.lat)
        val p2 = Math.toRadians(lat)
        val dp = p2 - p1
        val dl = Math.toRadians(lon - a.lon)
        val h = sin(dp / 2) * sin(dp / 2) + cos(p1) * cos(p2) * sin(dl / 2) * sin(dl / 2)
        return 2 * r * asin(sqrt(minOf(1.0, h)))
    }

    private fun bearing(a: Position, lat: Double, lon: Double): Double {
        val p1 = Math.toRadians(a.lat)
        val p2 = Math.toRadians(lat)
        val dl = Math.toRadians(lon - a.lon)
        val deg = Math.toDegrees(atan2(sin(dl) * cos(p2), cos(p1) * sin(p2) - sin(p1) * cos(p2) * cos(dl)))
        return (deg + 360.0) % 360.0
    }

    private fun clockwise(theta: Double, from: Double, to: Double): Boolean {
        val extent = ((to - from) % 360.0 + 360.0) % 360.0
        return ((theta - from) % 360.0 + 360.0) % 360.0 <= extent
    }

    /** The terrain of [table] below, by the definition of step 21. */
    private fun reference(lat: Double, lon: Double): Double {
        val d = distance(interlaken, lat, lon)
        val theta = bearing(interlaken, lat, lon)
        val north = Math.toRadians(lat - interlaken.lat) * r
        val ground = 600.0
        return when {
            d <= 5.0 -> ground
            d >= 1000.0 && d < 2000.0 && clockwise(theta, 80.0, 100.0) -> ground + 1000.0
            d >= 3000.0 && d < 4000.0 && clockwise(theta, 170.0, 190.0) -> atThirtyDegrees(ground, d)
            d >= 1500.0 && d < 2500.0 && clockwise(theta, 350.0, 10.0) -> 2500.0
            north >= -6000.0 && north < -5000.0 -> 900.0
            else -> 700.0
        }
    }

    /** A sector's height `at 30°` at the distance [d]: seen from the ground at that elevation angle (EARTH-3, TERR-4). */
    private fun atThirtyDegrees(ground: Double, d: Double) = ground + d * tan(Math.toRadians(30.0)) + d * d * (1 - k) / (2 * r)

    private val table = listOf(
        header,
        listOf("ground", "", "", "", "600 m"),
        listOf("sector", "1 km", "2 km", "80°–100°", "1000 m above the ground"),
        listOf("sector", "3 km", "4 km", "170°–190°", "at 30°"),
        listOf("sector", "1500 m", "2500 m", "350°–10°", "2500 m"),
        listOf("band", "-6 km", "-5 km", "", "900 m"),
        listOf("plain", "", "", "", "700 m")
    )

    private fun tileOf(lat: Double, lon: Double, z: Int): TileKeyH {
        val x = floor((lon + 180.0) / 360.0 * (1 shl z)).toInt()
        val latR = Math.toRadians(lat)
        val y = floor((1 - Math.log(tan(latR) + 1 / cos(latR)) / PI) / 2 * (1 shl z)).toInt()
        return TileKeyH(z, x, y)
    }

    private fun decode(bytes: ByteArray): IntArray {
        val image = PlatformDecoder().decodeImage(bytes)
        assertNotNull("the tile does not decode", image)
        assertEquals(512, image!!.width)
        assertEquals(512, image.height)
        return image.pixels
    }

    // --- Step 20 -------------------------------------------------------------------------------------

    @Test
    fun aPlainIsTheSameUniformTileAtEveryZoom() {
        val terrain = SyntheticTerrain.plain(1200.0)
        val argb = Terrarium.argb(1200.0)
        for (z in 0..15) {
            val key = tileOf(interlaken.lat, interlaken.lon, z)
            val answer = terrain.answer(key)
            assertEquals(200, answer.status)
            assertEquals("image/webp", answer.headers["Content-Type"])
            assertSame(WebpWriter.uniformTile(argb), terrain.tile(key))
        }
        for (p in decode(terrain.tile(TileKeyH(3, 4, 2))!!)) assertEquals(1200.0, Terrarium.height(p), 0.0)
        assertEquals(1200.0, terrain.heightAt(-80.0, 170.0), 0.0)
    }

    @Test
    fun aPlainThatTerrariumCannotHoldIsRefused() {
        for (h in listOf(40000.0, -40000.0)) {
            try {
                SyntheticTerrain.plain(h)
                fail("a plain at $h m")
            } catch (e: IllegalArgumentException) {
                assertTrue(e.message!!, e.message!!.contains("cannot be encoded"))
            }
        }
        assertEquals(Terrarium.MAX_M, Terrarium.height(Terrarium.argb(SyntheticTerrain.plain(Terrarium.MAX_M).plainM)), 0.0)
    }

    // --- Step 21 -------------------------------------------------------------------------------------

    @Test
    fun everyPixelHoldsTheHeightAtItsCentreAtEveryZoom() {
        val faults = ArrayList<String>()
        val terrain = SyntheticTerrain.around(interlaken, table) { faults.add(it) }
        val keys = listOf(
            tileOf(interlaken.lat, interlaken.lon, 14),
            tileOf(interlaken.lat, interlaken.lon, 13),
            tileOf(interlaken.lat - 0.03, interlaken.lon + 0.01, 14),
            tileOf(interlaken.lat, interlaken.lon, 12),
            tileOf(interlaken.lat, interlaken.lon, 10)
        )
        val seen = HashSet<Double>()
        for (key in keys) {
            val pixels = decode(terrain.tile(key)!!)
            for (j in 0 until 512) {
                val lat = latAt(key.y * 512.0 + j, key.z)
                for (i in 0 until 512) {
                    val lon = lonAt(key.x * 512.0 + i, key.z)
                    val expected = round(reference(lat, lon) * 256.0) / 256.0
                    val actual = Terrarium.height(pixels[j * 512 + i])
                    if (expected != actual) fail("$key pixel $i, $j ($lat° N, $lon° E): $actual m, expected $expected m")
                    seen.add(if (expected > 2500.0 || expected in 2000.0..2499.0) -1.0 else expected)
                }
            }
        }
        // Each part reached some pixel: ground (z14), sector above the ground, at 30° (as -1), the absolute sector, band, plain.
        for (h in listOf(600.0, 1600.0, -1.0, 2500.0, 900.0, 700.0)) assertTrue("no pixel at $h m: $seen", h in seen)
        assertTrue(faults.toString(), faults.isEmpty())
    }

    @Test
    fun theTerrainHasTheHeightOfItsPartsWherever() {
        val terrain = SyntheticTerrain.around(interlaken, table) { fail(it) }
        // 1.5 km east: the sector above the ground; 3.5 km south: at 30°; 2 km north: 2500 m; 5.5 km south off the sectors: the band.
        assertEquals(600.0, terrain.heightAt(interlaken.lat, interlaken.lon), 0.0)
        val east = Math.toDegrees(1500.0 / (r * cos(Math.toRadians(interlaken.lat))))
        assertEquals(1600.0, terrain.heightAt(interlaken.lat, interlaken.lon + east), 0.0)
        val d = 3500.0
        val south = terrain.heightAt(interlaken.lat - Math.toDegrees(d / r), interlaken.lon)
        assertEquals(atThirtyDegrees(600.0, d), south, 1e-6)
        assertEquals(2500.0, terrain.heightAt(interlaken.lat + Math.toDegrees(2000.0 / r), interlaken.lon), 0.0)
        assertEquals(900.0, terrain.heightAt(interlaken.lat - Math.toDegrees(5500.0 / r), interlaken.lon + 0.05), 0.0)
        assertEquals(700.0, terrain.heightAt(interlaken.lat + 0.3, interlaken.lon), 0.0)
        // Without a plain row the plain is the ground's height; without a ground row, 500 m.
        val bare = SyntheticTerrain.around(interlaken, listOf(header)) { fail(it) }
        assertEquals(500.0, bare.heightAt(interlaken.lat + 1.0, interlaken.lon), 0.0)
        val grounded = SyntheticTerrain.around(interlaken, listOf(header, listOf("ground", "", "", "", "800 m"))) { fail(it) }
        assertEquals(800.0, grounded.heightAt(interlaken.lat + 1.0, interlaken.lon), 0.0)
    }

    @Test
    fun theFirstPartThatHoldsAPositionApplies() {
        val terrain = SyntheticTerrain.around(
            interlaken,
            listOf(
                header,
                listOf("band", "-10 km", "10 km", "", "900 m"),
                listOf("sector", "0 m", "3 km", "0°–359.75°", "1200 m"),
                listOf("sector", "0 m", "2 km", "0°–90°", "1500 m"),
                listOf("no heights", "1 km", "2 km", "270°–300°", "")
            )
        ) { fail(it) }
        // The ground within 5 m, before the sectors; the first sector before the second; the sectors before the band.
        assertEquals(500.0, terrain.heightAt(interlaken.lat + Math.toDegrees(4.0 / r), interlaken.lon), 0.0)
        assertEquals(1200.0, terrain.heightAt(interlaken.lat + Math.toDegrees(1000.0 / r), interlaken.lon + 0.001), 0.0)
        assertEquals(900.0, terrain.heightAt(interlaken.lat + Math.toDegrees(5000.0 / r), interlaken.lon), 0.0)
        // No heights before everything: 1.5 km west-north-west.
        val west = terrain.heightAt(interlaken.lat + 0.004, interlaken.lon - 0.017)
        assertTrue("$west", west.isNaN())
    }

    @Test
    fun aTileThatTouchesAPartWithoutHeightsIsUnavailableAndOnlySuchATile() {
        val terrain = SyntheticTerrain.around(
            interlaken,
            listOf(header, listOf("no heights", "20 km", "25 km", "45°–135°", ""))
        ) { fail(it) }
        val z = 12
        val centre = tileOf(interlaken.lat, interlaken.lon, z)
        var unavailable = 0
        var available = 0
        for (dy in -4..4) {
            for (dx in -1..5) {
                val key = TileKeyH(z, centre.x + dx, centre.y + dy)
                val touches = touchesDensely(key) { lat, lon ->
                    val d = distance(interlaken, lat, lon)
                    d >= 20_000.0 && d < 25_000.0 && clockwise(bearing(interlaken, lat, lon), 45.0, 135.0)
                }
                val status = terrain.answer(key).status
                assertEquals("$key", if (touches) 500 else 200, status)
                if (touches) unavailable++ else available++
            }
        }
        assertTrue("$unavailable unavailable", unavailable >= 5)
        assertTrue("$available available", available >= 20)
        // At every zoom: the tile that holds the whole ring is unavailable, the anchor's zoom-14 tile is not.
        assertEquals(500, terrain.answer(tileOf(interlaken.lat, interlaken.lon, 8)).status)
        assertEquals(200, terrain.answer(tileOf(interlaken.lat, interlaken.lon, 14)).status)
        assertEquals("text/plain", terrain.answer(tileOf(interlaken.lat, interlaken.lon, 8)).headers["Content-Type"])
    }

    /** Whether the square of [key], edges included, holds a position where [hit] holds: every pixel centre and the edges at every 1/8 pixel. */
    private fun touchesDensely(key: TileKeyH, hit: (Double, Double) -> Boolean): Boolean {
        val x0 = key.x * 512.0
        val y0 = key.y * 512.0
        for (s in 0..512 * 8) {
            val t = s / 8.0 - 0.5
            if (hit(latAt(y0 - 0.5, key.z), lonAt(x0 + t, key.z))) return true
            if (hit(latAt(y0 + 511.5, key.z), lonAt(x0 + t, key.z))) return true
            if (hit(latAt(y0 + t, key.z), lonAt(x0 - 0.5, key.z))) return true
            if (hit(latAt(y0 + t, key.z), lonAt(x0 + 511.5, key.z))) return true
        }
        for (j in 0 until 512) for (i in 0 until 512) if (hit(latAt(y0 + j, key.z), lonAt(x0 + i, key.z))) return true
        return false
    }

    @Test
    fun aHeightThatTerrariumCannotHoldFailsTheScenarioAndItsTileIsUnavailable() {
        val faults = ArrayList<String>()
        val terrain = SyntheticTerrain.around(
            interlaken,
            listOf(header, listOf("sector", "10 km", "40 km", "0°–359.75°", "at 85°"))
        ) { faults.add(it) }
        assertEquals(200, terrain.answer(tileOf(interlaken.lat, interlaken.lon, 14)).status)
        assertTrue(faults.isEmpty())
        val far = tileOf(interlaken.lat + 0.2, interlaken.lon, 12)
        assertEquals(500, terrain.answer(far).status)
        assertEquals(1, faults.size)
        assertTrue(faults[0], faults[0].contains("cannot be encoded") && faults[0].contains("$far"))
    }

    @Test
    fun theTableIsReadStrictly() {
        fun message(vararg rows: List<String>): String = try {
            SyntheticTerrain.around(interlaken, listOf(header) + rows.toList()) {}
            fail("accepted ${rows.toList()}")
            ""
        } catch (e: IllegalArgumentException) {
            e.message!!
        }
        assertEquals(
            "row 1 (`hill`): no part `hill`; the parts are ground, plain, sector, band and no heights",
            message(listOf("hill", "1 km", "2 km", "0°–90°", "900 m"))
        )
        val backwards = listOf("sector", "2 km", "1 km", "0°–90°", "at 30°")
        assertEquals("row 1 (`sector`): `from` 2 km is not less than `to` 1 km", message(backwards))
        assertTrue(message(listOf("sector", "1 km", "2 km", "0-90", "900 m")).contains("is no range of azimuths"))
        assertTrue(message(listOf("sector", "1 km", "2 km", "0°–90°", "high")).contains("is no height"))
        assertTrue(message(listOf("sector", "1 km", "2 km", "0°–90°", "at 90°")).contains("elevation angle"))
        assertTrue(message(listOf("ground", "1 km", "", "", "900 m")).contains("takes no `from`"))
        assertTrue(message(listOf("no heights", "1 km", "2 km", "0°–90°", "900 m")).contains("takes no `height`"))
        assertTrue(message(listOf("band", "1 km", "2 km", "0°–90°", "900 m")).contains("takes no `azimuths`"))
        assertTrue(message(listOf("plain", "", "", "", "40000 m")).contains("cannot be encoded"))
        assertTrue(message(listOf("ground", "", "", "", "600 m"), listOf("ground", "", "", "", "700 m")).contains("given twice"))
        try {
            SyntheticTerrain.around(interlaken, listOf(listOf("part", "from", "to", "height"))) {}
            fail("accepted four columns")
        } catch (e: IllegalArgumentException) {
            assertTrue(e.message!!, e.message!!.contains("expected part, from, to, azimuths, height"))
        }
    }

    @Test
    fun azimuthsRunClockwiseWithBothEndsIncluded() {
        assertTrue(SyntheticTerrain.within(80.0, 80.0, 100.0))
        assertTrue(SyntheticTerrain.within(100.0, 80.0, 100.0))
        assertTrue(!SyntheticTerrain.within(100.001, 80.0, 100.0))
        assertTrue(SyntheticTerrain.within(355.0, 350.0, 10.0))
        assertTrue(SyntheticTerrain.within(5.0, 350.0, 10.0))
        assertTrue(!SyntheticTerrain.within(20.0, 350.0, 10.0))
        // A range that holds every grid azimuth is every direction.
        assertTrue(SyntheticTerrain.within(359.9, 0.0, 359.75))
        assertTrue(SyntheticTerrain.within(359.9, 0.0, 360.0))
    }
}
