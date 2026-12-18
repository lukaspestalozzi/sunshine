package sunshine.core

import java.util.concurrent.CancellationException
import kotlin.math.PI
import kotlin.math.atan
import kotlin.math.cos
import kotlin.math.ln
import kotlin.math.sinh
import kotlin.math.tan
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertThrows
import org.junit.Assert.assertTrue
import org.junit.Test

/** TERR-1 to TERR-3: pixel centres, bilinear interpolation across borders and 180°, missing tiles, the altitude. */
class TerrainTest {
    /** A loader of fixed answers that records what it was asked; a key it does not hold answers "unavailable". */
    private class Loader(val answers: (TileKey) -> TileAnswer) : TileLoader {
        val asked = ArrayList<List<TileKey>>()

        override fun load(keys: Collection<TileKey>, cancel: Cancel): Map<TileKey, TileAnswer> {
            asked += keys.toList()
            return keys.associateWith(answers)
        }

        fun all(): List<TileKey> = asked.flatten()
    }

    private val never = Cancel { false }

    /** A tile whose every pixel has the height [f] of its global pixel column and row. */
    private fun tile(key: TileKey, f: (Int, Int) -> Double): TileAnswer.Data {
        val heights = DoubleArray(512 * 512) { f(key.x * 512 + it % 512, key.y * 512 + it / 512) }
        return TileAnswer.Data(DemTile.ofHeights(key, heights, 512))
    }

    private fun flat(key: TileKey, h: Double) = tile(key) { _, _ -> h }

    /** TERR-1's global pixel of a position, computed here independently. */
    private fun pixel(p: LatLon, z: Int): DoubleArray {
        val n = 512.0 * (1 shl z)
        val phi = Math.toRadians(p.lat)
        return doubleArrayOf((p.lon + 180.0) / 360.0 * n - 0.5, (1.0 - ln(tan(phi) + 1.0 / cos(phi)) / PI) / 2.0 * n - 0.5)
    }

    private fun keys(vararg k: String): Set<TileKey> = k.map { s ->
        s.split('/').map(String::toInt).let { TileKey(it[0], it[1], it[2]) }
    }.toSet()

    @Test
    fun theTilesOfAnElevationAreThoseOfItsFourPixels() {
        // README 3.6, ref-27: one, two or four zoom-12 tiles; both sides of the 180° meridian; none beyond the limit.
        assertEquals(keys("12/2137/1445"), tilesAt(LatLon(46.6863, 7.8632), 12))
        assertEquals(keys("12/2137/1445", "12/2138/1445"), tilesAt(LatLon(46.6863, 7.91016), 12))
        assertEquals(keys("12/2137/1447", "12/2138/1447", "12/2137/1448", "12/2138/1448"), tilesAt(LatLon(46.55886, 7.91016), 12))
        assertEquals(keys("12/4095/1445", "12/0/1445"), tilesAt(LatLon(46.6863, 180.0), 12))
        assertEquals(keys("12/4095/1445"), tilesAt(LatLon(46.6863, 179.9999), 12))
        assertEquals(keys("12/4095/1445", "12/0/1445"), tilesAt(LatLon(46.6863, -180.0), 12))
        for (p in listOf(LatLon(85.1, 7.8632), LatLon(-85.1, 7.8632), LatLon(85.1, -180.0), LatLon(-85.1, 179.9999))) {
            assertEquals("$p", emptySet<TileKey>(), tilesAt(p, 12))
        }
    }

    @Test
    fun aPixelHoldsTheHeightAtItsCentre() {
        // A synthetic 2 × 2 world at zoom 0 (README 3.6, ref-26): the centres lie at whole pixel coordinates.
        val loader = Loader { TileAnswer.Data(DemTile.ofHeights(it, doubleArrayOf(0.0, 10.0, 20.0, 30.0), 2)) }
        val terrain = TileTerrain(loader, tileSizePx = 2)
        val points = listOf(LatLon(0.0, -90.0), LatLon(0.0, -45.0), LatLon(0.0, 0.0))
        terrain.prepare(points.flatMap { tilesAt(it, 0, 2) }, never)
        assertEquals(10.0, terrain.height(points[0], 0), 1e-9)
        assertEquals(12.5, terrain.height(points[1], 0), 1e-9)
        assertEquals(15.0, terrain.height(points[2], 0), 1e-9)
        assertEquals(0.0, terrain.heightAtPixel(0.0, 0.0, 0), 0.0)
        assertEquals(30.0, terrain.heightAtPixel(1.0, 1.0, 0), 0.0)
        // Columns wrap: halfway between the last column and the first.
        assertEquals(5.0, terrain.heightAtPixel(1.5, 0.0, 0), 1e-9)
        assertEquals(5.0, terrain.heightAtPixel(-0.5, 0.0, 0), 1e-9)
        // Rows end at the world's edge: the half pixel beyond the outermost centre takes its row.
        assertEquals(20.0, terrain.heightAtPixel(0.0, 1.4, 0), 1e-9)
        assertTrue(terrain.heightAtPixel(0.0, 1.6, 0).isNaN())
        assertEquals(listOf(TileKey(0, 0, 0)), loader.all())
    }

    @Test
    fun heightsAreInterpolatedAcrossTileBordersAndThe180thMeridian() {
        // A ramp in global pixels: the bilinear interpolation of a linear function is that function.
        val ramp = { c: Int, r: Int -> 0.25 * (c % 4096) + 0.5 * (r - 1444 * 512) }
        val loader = Loader { tile(it, ramp) }
        val terrain = TileTerrain(loader)
        val p = LatLon(46.55886, 7.91016)
        terrain.prepare(tilesAt(p, 12), never)
        val (x, y) = pixel(p, 12).let { it[0] to it[1] }
        assertEquals(0.25 * (x % 4096) + 0.5 * (y - 1444 * 512), terrain.height(p, 12), 1e-9)
        assertEquals(4, loader.all().size)
        // At 180°: the last column of tile 4095 and the first of tile 0, of one row.
        val west = LatLon(46.6863, 180.0)
        val flatWest = Loader { flat(it, if (it.x == 0) 200.0 else 100.0) }
        val across = TileTerrain(flatWest)
        across.prepare(tilesAt(west, 12), never)
        assertEquals(150.0, across.height(west, 12), 1e-9)
        assertEquals(150.0, across.height(LatLon(46.6863, -180.0), 12), 1e-9)
        assertEquals(keys("12/4095/1445", "12/0/1445"), across.tilesRead())
    }

    @Test
    fun aPixelOfWeightZeroIsNotRead() {
        // On a pixel centre's column the next column has no weight: its tile may be unavailable.
        val loader = Loader { if (it.x == 1) TileAnswer.Unavailable else flat(it, 42.0) }
        val terrain = TileTerrain(loader)
        terrain.prepare(listOf(TileKey(12, 0, 0), TileKey(12, 1, 0)), never)
        assertEquals(42.0, terrain.heightAtPixel(511.0, 100.5, 12), 0.0)
        assertTrue(terrain.heightAtPixel(511.25, 100.5, 12).isNaN())
        assertEquals(setOf(TileKey(12, 0, 0)), tilesAtPixel(511.0, 100.5, 12))
    }

    @Test
    fun aHeightThatNeedsAnUnavailableTileIsUnknownWithoutFallback() {
        val loader = Loader { if (it.z == 14) TileAnswer.Unavailable else flat(it, 7.0) }
        val terrain = TileTerrain(loader)
        val p = LatLon(46.6863, 7.8632)
        terrain.prepare(tilesAt(p, 14), never)
        assertTrue(terrain.height(p, 14).isNaN())
        // TERR-2: any other failure has no fallback; no coarser tile is asked for.
        assertTrue(loader.all().all { it.z == 14 })
        // A tile that nobody prepared is not read either.
        assertTrue(TileTerrain(loader).height(p, 12).isNaN())
    }

    @Test
    fun aMissingTileAtZoom12OrCoarserIsOpenSea() {
        val loader = Loader { TileAnswer.NotPublished }
        val terrain = TileTerrain(loader)
        val p = LatLon(43.0, 5.0)
        for (z in 10..12) {
            terrain.prepare(tilesAt(p, z), never)
            assertEquals(0.0, terrain.height(p, z), 0.0)
        }
        assertTrue(loader.all().all { it.z in 10..12 })
    }

    @Test
    fun aMissingTileAtZoom14IsReplacedByZoom13AcrossItsBorders() {
        // Zoom 13 is a ramp; a 404 tile of zoom 14 takes it at its own pixel centres, (c + 0.5) / 2 − 0.5.
        val x0 = 4273 * 512
        val y0 = 2891 * 512
        val ramp13 = { c: Int, r: Int -> 0.25 * (c - x0) + 0.5 * (r - y0) }
        val loader = Loader { if (it.z == 14) TileAnswer.NotPublished else tile(it, ramp13) }
        val terrain = TileTerrain(loader)
        val child = TileKey(14, 8548, 5784)
        terrain.prepare(listOf(child), never)
        // The child's left and top half pixel reach into the parent's west and north neighbours.
        assertEquals(listOf(child), loader.asked[0])
        assertEquals(keys("13/4274/2892", "13/4273/2892", "13/4274/2891", "13/4273/2891"), loader.asked[1].toSet())
        val x = 8548 * 512 + 0.2
        val y = 5784 * 512 + 0.3
        assertEquals(ramp13Of(x / 2 - 0.25, y / 2 - 0.25, x0, y0), terrain.heightAtPixel(x, y, 14), 1e-9)
        val far = 8548 * 512 + 300.7
        assertEquals(ramp13Of(far / 2 - 0.25, y / 2 - 0.25, x0, y0), terrain.heightAtPixel(far, y, 14), 1e-9)
        assertEquals(setOf(child) + loader.asked[1], terrain.tilesRead())
    }

    private fun ramp13Of(x: Double, y: Double, x0: Int, y0: Int) = 0.25 * (x - x0) + 0.5 * (y - y0)

    @Test
    fun missingTilesAtZooms14And13AreReplacedByZoom12() {
        val x0 = 2136 * 512
        val y0 = 1445 * 512
        val loader = Loader { if (it.z >= 13) TileAnswer.NotPublished else tile(it) { c, r -> 0.25 * (c - x0) + 0.5 * (r - y0) } }
        val terrain = TileTerrain(loader)
        val x = 8549 * 512 + 100.4
        val y = 5784 * 512 + 200.9
        terrain.prepare(tilesAtPixel(x, y, 14), never)
        assertTrue(loader.all().any { it.z == 12 })
        val x12 = (x / 2 - 0.25) / 2 - 0.25
        val y12 = (y / 2 - 0.25) / 2 - 0.25
        assertEquals(0.25 * (x12 - x0) + 0.5 * (y12 - y0), terrain.heightAtPixel(x, y, 14), 1e-9)
        // All missing down to zoom 12: open sea.
        val sea = TileTerrain(Loader { TileAnswer.NotPublished })
        sea.prepare(tilesAtPixel(x, y, 14), never)
        assertEquals(0.0, sea.heightAtPixel(x, y, 14), 0.0)
        assertFalse(sea.tilesRead().any { it.z < 12 })
    }

    @Test
    fun theHighestHeightOfPreparedTilesBoundsEveryHeightTheyGive() {
        // Data: each tile's own highest pixel; a height between pixels never lies above it.
        val ramp = Loader { tile(it) { c, r -> 1000.0 + 0.25 * (c % 512) + (r % 512) * 0.5 } }
        val terrain = TileTerrain(ramp)
        val two = keys("12/2136/1445", "12/2137/1445")
        terrain.prepare(two, never)
        assertEquals(1000.0 + 0.25 * 511 + 0.5 * 511, terrain.highestHeight(two), 0.0)
        assertEquals(Double.NEGATIVE_INFINITY, terrain.highestHeight(emptyList()), 0.0)
        // A tile not prepared, or unavailable, has heights that are unknown: no bound.
        assertEquals(Double.POSITIVE_INFINITY, terrain.highestHeight(two + keys("12/2138/1445")), 0.0)
        val gaps = TileTerrain(Loader { if (it.x == 2137) TileAnswer.Unavailable else flat(it, 700.0) })
        gaps.prepare(two, never)
        assertEquals(Double.POSITIVE_INFINITY, gaps.highestHeight(two), 0.0)
        assertEquals(700.0, gaps.highestHeight(keys("12/2136/1445")), 0.0)
        // Open sea at zoom 12 is 0 m; a tile of zoom 14 not published takes the highest of the coarser tiles it reads.
        val sea = TileTerrain(Loader { TileAnswer.NotPublished })
        val child = keys("14/8548/5784")
        sea.prepare(child, never)
        assertEquals(0.0, sea.highestHeight(child), 0.0)
        val coarse = TileTerrain(Loader { if (it.z == 14) TileAnswer.NotPublished else flat(it, 100.0 + it.x % 3) })
        coarse.prepare(child, never)
        assertEquals(100.0 + 4274 % 3, coarse.highestHeight(child), 0.0)
        val brokenParent = TileTerrain(
            Loader {
                when {
                    it.z == 14 -> TileAnswer.NotPublished
                    it.x == 4273 -> TileAnswer.Unavailable
                    else -> flat(it, 1.0)
                }
            }
        )
        brokenParent.prepare(child, never)
        assertEquals(Double.POSITIVE_INFINITY, brokenParent.highestHeight(child), 0.0)
    }

    @Test
    fun preparedTilesAreNotAskedForAgain() {
        val loader = Loader { flat(it, 1.0) }
        val terrain = TileTerrain(loader)
        val keys = tilesAt(LatLon(46.55886, 7.91016), 12)
        terrain.prepare(keys, never)
        terrain.prepare(keys, never)
        assertEquals(1, loader.asked.size)
    }

    @Test
    fun releasedTilesAreForgottenAndDecidedAgain() {
        // BUDGET-6: a reader of many tiles gives back those it is done with.
        val loader = Loader { flat(it, it.x.toDouble()) }
        val terrain = TileTerrain(loader)
        val a = TileKey(12, 2137, 1445)
        val b = TileKey(12, 2138, 1445)
        terrain.prepare(listOf(a, b), never)
        assertEquals(2137.0, terrain.heightAtPixel(2137 * 512 + 10.5, 1445 * 512 + 10.5, 12), 0.0)
        terrain.release(listOf(a))
        assertTrue(terrain.heightAtPixel(2137 * 512 + 10.5, 1445 * 512 + 10.5, 12).isNaN())
        assertEquals(2138.0, terrain.heightAtPixel(2138 * 512 + 10.5, 1445 * 512 + 10.5, 12), 0.0)
        // Released twice, or never prepared: nothing happens.
        terrain.release(listOf(a, TileKey(12, 1, 1)))
        terrain.prepare(listOf(a, b), never)
        assertEquals(listOf(setOf(a, b), setOf(a)), loader.asked.map { it.toSet() })
        assertEquals(2137.0, terrain.heightAtPixel(2137 * 512 + 10.5, 1445 * 512 + 10.5, 12), 0.0)
        assertEquals(setOf(a, b), terrain.tilesRead())
    }

    @Test
    fun aReleasedTileThatIsNotPublishedIsDecidedAgainAndItsFallbacksStay() {
        // Its fallbacks are few (zooms 13 and 14 only) and a later band of a horizon reads them itself.
        val loader = Loader { if (it.z == 14) TileAnswer.NotPublished else flat(it, 7.0) }
        val terrain = TileTerrain(loader)
        val child = TileKey(14, 8548, 5784)
        val parent = TileKey(13, 4274, 2892)
        terrain.prepare(listOf(child), never)
        val x = 8548 * 512 + 300.2
        val y = 5784 * 512 + 300.3
        assertEquals(7.0, terrain.heightAtPixel(x, y, 14), 0.0)
        terrain.release(listOf(child))
        assertTrue(terrain.heightAtPixel(x, y, 14).isNaN())
        assertEquals(7.0, terrain.heightAtPixel(4274 * 512 + 100.5, 2892 * 512 + 100.5, 13), 0.0)
        // A fallback that the reader prepared and released itself stays too.
        terrain.prepare(listOf(parent), never)
        terrain.release(listOf(parent))
        assertEquals(7.0, terrain.heightAtPixel(4274 * 512 + 100.5, 2892 * 512 + 100.5, 13), 0.0)
        terrain.prepare(listOf(child), never)
        assertEquals(7.0, terrain.heightAtPixel(x, y, 14), 0.0)
        assertEquals(2, loader.all().count { it == child })
        assertEquals(1, loader.all().count { it == parent })
    }

    @Test
    fun aReleasedUnavailableTileIsStillKnownToHoldNoData() {
        val loader = Loader { TileAnswer.Unavailable }
        val terrain = TileTerrain(loader)
        val key = TileKey(10, 534, 361)
        terrain.prepare(listOf(key), never)
        terrain.release(listOf(key))
        assertTrue(terrain.withoutData(key))
        terrain.prepare(listOf(key), never)
        assertEquals(1, loader.asked.size)
    }

    @Test
    fun aCancelledPrepareLeavesItsTilesForLater() {
        var stop = false
        val loader = object : TileLoader {
            var calls = 0

            override fun load(keys: Collection<TileKey>, cancel: Cancel): Map<TileKey, TileAnswer> {
                calls++
                stop = true
                // A loader that gives up when cancelled answers only part of the keys.
                return if (cancel.cancelled()) emptyMap() else keys.associateWith { flat(it, 3.0) }
            }
        }
        val terrain = TileTerrain(loader)
        val p = LatLon(46.6863, 7.8632)
        terrain.prepare(tilesAt(p, 12), Cancel { stop })
        assertTrue(terrain.height(p, 12).isNaN())
        assertEquals(3.0, altitude(terrain, p, never), 0.0)
        assertEquals(2, loader.calls)
    }

    @Test
    fun theAltitudeReadsAtMostFourTilesOfZoom12() {
        val loader = Loader { flat(it, 1234.6015625) }
        val terrain = TileTerrain(loader)
        assertEquals(1234.6015625, altitude(terrain, LatLon(46.55886, 7.91016), never), 0.0)
        assertEquals(4, terrain.tilesRead().size)
        assertTrue(terrain.tilesRead().all { it.z == 12 })
    }

    @Test
    fun beyondTheMapsLimitTheAltitudeIsUnknownAndNoTileIsRead() {
        val loader = Loader { flat(it, 1.0) }
        val terrain = TileTerrain(loader)
        assertTrue(altitude(terrain, LatLon(85.1, 7.0), never).isNaN())
        assertTrue(altitude(terrain, LatLon(-85.06, 7.0), never).isNaN())
        assertTrue(loader.asked.isEmpty())
        // At the limit itself the outermost row is read.
        assertEquals(1.0, altitude(terrain, LatLon(MAX_LATITUDE, 7.0), never), 0.0)
        assertEquals(1.0, altitude(terrain, LatLon(-MAX_LATITUDE, 7.0), never), 0.0)
    }

    @Test
    fun aCancelledAltitudeThrows() {
        val terrain = TileTerrain(Loader { flat(it, 1.0) })
        assertThrows(CancellationException::class.java) { altitude(terrain, LatLon(46.0, 7.0), Cancel { true }) }
    }

    @Test
    fun heightsReadFromSeveralThreadsAgree() {
        val loader = Loader { tile(it) { c, r -> ((c * 31 + r * 17) % 1000).toDouble() } }
        val terrain = TileTerrain(loader)
        terrain.prepare(listOf(TileKey(12, 10, 10), TileKey(12, 11, 10), TileKey(12, 10, 11), TileKey(12, 11, 11)), never)
        val expected = DoubleArray(1000) { terrain.heightAtPixel(5120.0 + it * 0.9, 5300.0 + it * 0.37, 12) }
        val failures = java.util.concurrent.atomic.AtomicInteger()
        val threads = (0 until 4).map { t ->
            java.lang.Thread {
                for (round in 0 until 200) {
                    for (i in (t * 7) % 1000 until 1000 step 3) {
                        if (terrain.heightAtPixel(5120.0 + i * 0.9, 5300.0 + i * 0.37, 12) != expected[i]) failures.incrementAndGet()
                    }
                }
            }
        }
        threads.forEach { it.start() }
        threads.forEach { it.join() }
        assertEquals(0, failures.get())
    }

    @Test
    fun theHarnessPixelInverseMatches() {
        // A check of this test's own arithmetic: the pixel of a position and back.
        val p = LatLon(46.6863, 7.8632)
        val (x, y) = pixel(p, 14).let { it[0] to it[1] }
        val n = 512.0 * (1 shl 14)
        val lat = Math.toDegrees(atan(sinh(PI * (1 - 2 * (y + 0.5) / n))))
        assertEquals(p.lat, lat, 1e-10)
        assertEquals(p.lon, (x + 0.5) / n * 360.0 - 180.0, 1e-10)
    }
}
