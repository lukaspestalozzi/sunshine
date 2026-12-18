package sunshine.core

import kotlin.math.abs
import kotlin.math.ceil
import kotlin.math.floor
import kotlin.math.pow
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class RegionsTest {
    private val interlaken = LatLon(46.6863, 7.8632)
    private val lauterbrunnen = LatLon(46.5935, 7.9091)

    /** The default window of the scenarios: 400 × 850 pt (STEPS 4.1), the map edge to edge (design D8 5). */
    private fun view(c: LatLon, zoom: Double, w: Double = 400.0, h: Double = 850.0) = ViewArea(c, zoom, w, h)

    /**
     * The map tiles of a view by hand: at map zoom Z a tile of tile zoom t is 512 · 2^Z / 2^t pt wide,
     * so the view's edges in world pt give its columns and rows directly, without degrees.
     */
    private fun mapTilesByHand(area: ViewArea): Int {
        val (cx, cy) = toWorld(area.center, area.zoom).let { it[0] to it[1] }
        var total = 0
        for (t in 6..17) {
            val tilePt = 512.0 * 2.0.pow(area.zoom) / 2.0.pow(t)
            val columns = ceil((cx + area.widthPt / 2) / tilePt).toInt() - floor((cx - area.widthPt / 2) / tilePt).toInt()
            val rows = ceil((cy + area.heightPt / 2) / tilePt).toInt() - floor((cy - area.heightPt / 2) / tilePt).toInt()
            total += columns * rows
        }
        return total
    }

    private fun mapTiles(area: ViewArea) = regionMapTiles(viewBounds(area)).toList()

    private fun elevationTiles(area: ViewArea) = regionElevationTiles(viewBounds(area)).toList()

    private fun perZoom(tiles: List<TileKey>): Map<Int, Int> = tiles.groupingBy { it.z }.eachCount().toSortedMap(compareByDescending { it })

    private fun within(expected: Int, actual: Int, percent: Double) =
        assertTrue("$actual is not within ±$percent % of $expected", abs(actual - expected) <= expected * percent / 100.0)

    // --- REG-3: the counts and the line of the scenarios -------------------------------------------

    @Test
    fun aSmallAreaAtMapZoom17Holds19MapTiles() {
        // REG-3 "The line gives the size, the tile counts and the minutes of a small area": 19 (±2 %), about 1 min.
        val area = view(interlaken, 17.0)
        val map = mapTiles(area)
        assertEquals(mapTilesByHand(area), map.size)
        within(19, map.size, 2.0)
        assertEquals(19, map.size)
        val elevation = elevationTiles(area)
        assertEquals(1L, downloadMinutes(map.size, elevation.size))
        assertEquals(mapOf(14 to 9, 13 to 4, 12 to 9, 11 to 20, 10 to 169), perZoom(elevation))
        assertEquals(211, elevation.size)
    }

    @Test
    fun theAreaOfMapZoom12HoldsAbout1937MapTilesAndTakes7Minutes() {
        // REG-3 "The line gives the ground size of a larger area and the minutes of its larger tile count":
        // 5.25 (±0.5) × 11.3 (±0.5) km, 1937 (±2 %) map tiles, 7 min.
        val area = view(interlaken, 12.0)
        val map = mapTiles(area)
        assertEquals(mapTilesByHand(area), map.size)
        within(1937, map.size, 2.0)
        assertEquals(1937, map.size)
        // The iOS window (402 × 874 pt) gives the same count (findings c7).
        assertEquals(1937, mapTiles(view(interlaken, 12.0, 402.0, 874.0)).size)
        val elevation = elevationTiles(area)
        assertEquals(mapOf(14 to 54, 13 to 20, 12 to 12, 11 to 30, 10 to 169), perZoom(elevation))
        val line = estimateLine(viewBounds(area), map.size, elevation.size)
        assertEquals("5.2 × 11.1 km, 1937 map tiles and 285 elevation tiles, about 7 min", line)
        val (w, h) = Regex("^([0-9.]+) × ([0-9.]+) km").find(line)!!.destructured
        assertEquals(5.25, w.toDouble(), 0.5)
        assertEquals(11.3, h.toDouble(), 0.5)
        // The scenario "The area to download stays the map view that Settings opened on": w ≤ 8, h ≥ 8.
        assertTrue(w.toDouble() <= 8.0 && h.toDouble() >= 8.0)
    }

    @Test
    fun theGroundSizeIsTheViewsWidthAndHeightAtItsCentre() {
        // By hand: 400 pt and 850 pt at the metres per pt of EARTH-4 at Interlaken, zoom 12.
        val b = viewBounds(view(interlaken, 12.0))
        val metres = metresPerPt(interlaken.lat, 12.0)
        val line = estimateLine(b, 1, 1)
        assertTrue(line, line.startsWith("${"%.1f".format(java.util.Locale.ROOT, 400 * metres / 1000)} × "))
        assertEquals(5.24, 400 * metres / 1000, 0.01)
        assertEquals(11.13, 850 * metres / 1000, 0.01)
    }

    @Test
    fun aZoom11RegionOfLauterbrunnen() {
        // spec/notes.md (binds nothing): 7406 map tiles, 413 elevation tiles with zoom 13 over the margin
        // of zoom 14, 10.5 × 22.3 km, 25 min.
        val area = view(lauterbrunnen, 11.0)
        val map = mapTiles(area)
        assertEquals(mapTilesByHand(area), map.size)
        assertEquals(7406, map.size)
        val elevation = elevationTiles(area)
        assertEquals(mapOf(14 to 144, 13 to 40, 12 to 24, 11 to 36, 10 to 169), perZoom(elevation))
        assertEquals(
            "10.5 × 22.3 km, 7406 map tiles and 413 elevation tiles, about 25 min",
            estimateLine(viewBounds(area), map.size, elevation.size)
        )
    }

    @Test
    fun theMinutesAreTheLargerCountAtFiveRequestsASecondRoundedUp() {
        assertEquals(1L, downloadMinutes(19, 211))
        assertEquals(7L, downloadMinutes(1937, 285))
        assertEquals(25L, downloadMinutes(7406, 413))
        assertEquals(1L, downloadMinutes(300, 0))
        assertEquals(2L, downloadMinutes(301, 0))
        assertEquals(2L, downloadMinutes(10, 301))
    }

    // --- REG-3: the conditions of the button ---------------------------------------------------------

    @Test
    fun anAreaAcrossThe180thMeridian() {
        assertTrue(crossesAntimeridian(view(LatLon(46.0, 179.99), 12.0)))
        assertTrue(crossesAntimeridian(view(LatLon(46.0, -179.99), 12.0)))
        assertFalse(crossesAntimeridian(view(LatLon(46.0, 179.9), 12.0)))
        assertFalse(crossesAntimeridian(view(interlaken, 11.0)))
        val b = viewBounds(view(LatLon(46.0, 179.99), 12.0))
        assertTrue("west ${b.west} east ${b.east}", b.west > b.east)
    }

    @Test
    fun theBoundsAreTheViewsCorners() {
        val b = viewBounds(view(interlaken, 12.0))
        val (cx, cy) = toWorld(interlaken, 12.0).let { it[0] to it[1] }
        assertEquals(cx - 200.0, toWorld(LatLon(b.north, b.west), 12.0)[0], 1e-6)
        assertEquals(cx + 200.0, toWorld(LatLon(b.south, b.east), 12.0)[0], 1e-6)
        assertEquals(cy - 425.0, toWorld(LatLon(b.north, b.west), 12.0)[1], 1e-6)
        assertEquals(cy + 425.0, toWorld(LatLon(b.south, b.east), 12.0)[1], 1e-6)
    }

    // --- REG-4: what a region holds ----------------------------------------------------------------

    @Test
    fun theRegionOfTheScenarioHoldsItsTilesWithTheirMargins() {
        // REG-4 "A downloaded region holds its map tiles and the elevation tiles with their margins":
        // the region of Interlaken at map zoom 17.
        val area = view(interlaken, 17.0)
        val map = mapTiles(area).toSet()
        val elevation = elevationTiles(area).toSet()
        assertTrue(TileKey(17, 68398, 46268) in map)
        assertTrue(TileKey(6, 33, 22) in map)
        assertFalse(TileKey(17, 68398, 46200) in map)
        assertTrue(TileKey(14, 8549, 5783) in elevation)
        assertTrue(TileKey(11, 1068, 722) in elevation)
        assertTrue(TileKey(10, 534, 357) in elevation)
        assertFalse(TileKey(14, 8549, 5771) in elevation)
        // findings c10: the tiles of the resumed download's scenario.
        assertTrue(TileKey(10, 534, 357) in regionElevationTiles(viewBounds(area)).toSet())
        // Each tile once, map tiles of zooms 6 to 17, elevation tiles of zooms 10 to 14.
        assertEquals(map.size, mapTiles(area).size)
        assertEquals(elevation.size, elevationTiles(area).size)
        assertEquals((6..17).toSet(), map.map { it.z }.toSet())
        assertEquals(setOf(10, 11, 12, 13, 14), elevation.map { it.z }.toSet())
    }

    @Test
    fun theElevationTilesHoldEveryPixelThatTheHorizonReadsFromTheArea() {
        // TERR-4: from any point of the area, the terrain up to each zoom's distance; TERR-1's bilinear
        // reads the pixels around a sample (tilesAt); TERR-2 reads zoom 13 where zoom 14 is missing.
        for (area in listOf(
            view(interlaken, 17.0),
            view(interlaken, 12.0),
            view(LatLon(69.65, 18.96), 13.0),
            view(LatLon(-33.92, 18.42), 15.0)
        )) {
            val b = viewBounds(area)
            val tiles = regionElevationTiles(b).toSet()
            val starts = listOf(
                LatLon(b.north, b.west), LatLon(b.north, b.east), LatLon(b.south, b.west), LatLon(b.south, b.east),
                LatLon((b.north + b.south) / 2, b.west), LatLon((b.north + b.south) / 2, b.east),
                LatLon(b.north, (b.west + b.east) / 2), LatLon(b.south, (b.west + b.east) / 2), area.center
            )
            for ((zoom, reach) in listOf(14 to 1_500.0, 13 to 1_500.0, 12 to 6_000.0, 11 to 25_000.0, 10 to 150_000.0)) {
                for (start in starts) {
                    for (bearing in 0 until 360 step 3) {
                        for (fraction in listOf(0.0, 0.5, 1.0)) {
                            val p = destination(start, bearing.toDouble(), reach * fraction)
                            for (key in tilesAt(p, zoom)) {
                                assertTrue("$key for ${p.lat}, ${p.lon} ($reach m from $start) is missing", key in tiles)
                            }
                        }
                    }
                }
            }
        }
    }

    @Test
    fun theElevationTilesStayNearTheirMargins() {
        // No tile of a zoom lies wholly farther than its margin and one tile from the area.
        val b = viewBounds(view(interlaken, 17.0))
        for (key in regionElevationTiles(b)) {
            val margin = REGION_ELEVATION_MARGINS.first { it.first == key.z }.second
            val tileM = 2.0 * Math.PI * EARTH_RADIUS_M / 2.0.pow(key.z)
            val north = fromWorld(0.0, key.y * 512.0, key.z.toDouble()).lat
            val south = fromWorld(0.0, (key.y + 1) * 512.0, key.z.toDouble()).lat
            val west = key.x / 2.0.pow(key.z) * 360.0 - 180.0
            val east = (key.x + 1) / 2.0.pow(key.z) * 360.0 - 180.0
            // The area is 164 × 348 m around Interlaken; the box's longitudes grow by the margin at its
            // most poleward latitude, a few per cent more than at Interlaken's.
            val northSouthM = abs(interlaken.lat.coerceIn(south, north) - interlaken.lat) * 111_194.93
            val eastWestM =
                abs(interlaken.lon.coerceIn(west, east) - interlaken.lon) * 111_194.93 * Math.cos(Math.toRadians(interlaken.lat))
            assertTrue("$key lies $northSouthM m north or south", northSouthM <= margin + 1_000.0)
            assertTrue("$key lies $eastWestM m east or west", eastWestM <= margin * 1.05 + 1_000.0)
            assertTrue(tileM > 0.0)
        }
    }

    // --- covering, wrapping and growing ---------------------------------------------------------------

    @Test
    fun tilesWrapAroundThe180thMeridian() {
        val across = tilesCovering(Bounds(0.0, 170.0, 10.0, -170.0), 4)
        assertEquals(setOf(15, 0), across.map { it.x }.toSet())
        assertEquals(setOf(7), across.map { it.y }.toSet())
        val beyond = tilesCovering(Bounds(0.0, 170.0, 10.0, 190.0), 4)
        assertEquals(across.toSet(), beyond.toSet())
        val world = tilesCovering(Bounds(-10.0, -180.0, 10.0, 180.0), 2)
        assertEquals(listOf(0, 1, 2, 3), world.map { it.x }.distinct().sorted())
        val wider = tilesCovering(Bounds(-10.0, -200.0, 10.0, 200.0), 2)
        assertEquals(wider.size, wider.toSet().size)
        assertEquals(world.toSet(), wider.toSet())
    }

    @Test
    fun anEdgeOnATileBorderTakesNoTileBeyondIt() {
        // 0° to 22.5° east at zoom 4 is exactly column 8; the equator is the border of rows 7 and 8.
        val tiles = tilesCovering(Bounds(-5.0, 0.0, 0.0, 22.5), 4)
        assertEquals(setOf(8), tiles.map { it.x }.toSet())
        assertEquals(setOf(8), tiles.map { it.y }.toSet())
    }

    @Test
    fun growingMovesTheEdgesByTheMarginOnTheSphere() {
        val b = Bounds(46.55, 7.85, 46.65, 7.95)
        val g = grow(b, 150_000.0)
        // spec/notes.md: 150 km at 46.6° N moves the southern and northern edges by 1.3490° (±0.0001°).
        assertEquals(1.349, b.south - g.south, 0.0001)
        assertEquals(1.349, g.north - b.north, 0.0001)
        // The longitudes by the margin at the grown box's latitude farthest from the equator.
        assertEquals(150_000.0, distanceM(LatLon(g.north, g.west), LatLon(g.north, b.west)), 150.0)
        // Near the map's limit the latitudes stop at it.
        val polar = grow(Bounds(84.0, 0.0, 85.0, 1.0), 150_000.0)
        assertEquals(MAX_LATITUDE, polar.north, 0.0)
        assertTrue(polar.east - polar.west > 30.0)
    }
}
