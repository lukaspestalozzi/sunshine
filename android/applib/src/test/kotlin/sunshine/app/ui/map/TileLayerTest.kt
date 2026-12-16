package sunshine.app.ui.map

import android.graphics.Bitmap
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Canvas
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.drawscope.CanvasDrawScope
import androidx.compose.ui.graphics.toArgb
import androidx.compose.ui.unit.Density
import androidx.compose.ui.unit.LayoutDirection
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.GraphicsMode
import sunshine.app.data.MapTile
import sunshine.app.data.TileSource
import sunshine.app.testhook.DrawnTile
import sunshine.app.ui.look.Palette
import sunshine.core.Camera
import sunshine.core.LatLon
import sunshine.core.MAX_LATITUDE
import sunshine.core.TileKey
import sunshine.core.ViewArea
import sunshine.core.fromWorld

/**
 * The map's tiles (VIEW-6, EARTH-2, EARTH-4, NETW-3): which tiles a view needs, and how a frame
 * draws them, their stand-ins and Fog, on a phone in portrait at 2 px per pt. Also the time of a
 * frame of 12 tiles on the JVM (BUDGET-3).
 */
@RunWith(RobolectricTestRunner::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
class TileLayerTest {
    private val density = 2f
    private val widthPt = 400.0
    private val heightPt = 850.0

    /**
     * A camera at map zoom 12 (tile zoom 13, tiles of 256 pt) whose view of 400 × 850 pt has its
     * left edge 156 pt into a tile and its top edge 10 pt into one: 3 columns and 4 rows of tiles.
     */
    private val twelve = Camera(fromWorld(256.0 * 4200 + 156 + 200, 256.0 * 2900 + 10 + 425, 12.0), 12.0)

    private fun solid(color: Color, sizePx: Int = 256): Bitmap =
        Bitmap.createBitmap(sizePx, sizePx, Bitmap.Config.ARGB_8888).apply { eraseColor(color.toArgb()) }

    private class Frame(val pixels: Bitmap, val drawn: List<DrawnTile>)

    private fun draw(painter: TilePainter, camera: Camera, tiles: (TileKey) -> MapTile, target: Bitmap? = null): Frame {
        val bitmap = target ?: Bitmap.createBitmap((widthPt * density).toInt(), (heightPt * density).toInt(), Bitmap.Config.ARGB_8888)
        val canvas = Canvas(android.graphics.Canvas(bitmap))
        var drawn: List<DrawnTile> = emptyList()
        CanvasDrawScope().draw(Density(density), LayoutDirection.Ltr, canvas, Size(bitmap.width.toFloat(), bitmap.height.toFloat())) {
            drawn = painter.draw(this, camera, tiles, report = true)
        }
        return Frame(bitmap, drawn)
    }

    private fun pixel(frame: Frame, xPt: Double, yPt: Double): Color =
        Color(frame.pixels.getPixel((xPt * density).toInt(), (yPt * density).toInt()))

    private fun keyAt(camera: Camera, xPt: Double, yPt: Double): Pair<TileKey, Pair<Double, Double>> {
        val grid = Grid(camera, widthPt, heightPt)
        val column = kotlin.math.floor((grid.left + xPt) / grid.tilePt).toInt()
        val row = kotlin.math.floor((grid.top + yPt) / grid.tilePt).toInt()
        return grid.key(column, row) to (column * grid.tilePt - grid.left to row * grid.tilePt - grid.top)
    }

    // --- The tiles in view ------------------------------------------------------------------------

    @Test
    fun theTilesInViewAreThoseOfTheTileZoomNearestTheCentreFirst() {
        val keys = tilesInView(ViewArea(twelve.center, twelve.zoom, widthPt, heightPt))
        assertEquals(12, keys.size)
        assertEquals(12, keys.toSet().size)
        assertTrue(keys.all { it.z == 13 })
        assertEquals((4200..4202).toSet(), keys.map { it.x }.toSet())
        assertEquals((2900..2903).toSet(), keys.map { it.y }.toSet())
        // The centre (356 pt, 435 pt into the grid) lies in the second column and the second row.
        assertEquals(TileKey(13, 4201, 2901), keys.first())
        val grid = Grid(twelve, widthPt, heightPt)
        val distances = keys.map { k ->
            val dx = (k.x + 0.5) * grid.tilePt - grid.centreX
            val dy = (k.y + 0.5) * grid.tilePt - grid.centreY
            dx * dx + dy * dy
        }
        assertEquals(distances.sorted(), distances)
    }

    @Test
    fun theTileZoomFollowsEarth4() {
        for ((zoom, tileZoom) in listOf(5.0 to 6, 11.49 to 12, 11.5 to 13, 12.0 to 13, 15.5 to 17, 17.0 to 17)) {
            val keys = tilesInView(ViewArea(LatLon(46.6863, 7.8632), zoom, widthPt, heightPt))
            assertTrue("$zoom", keys.isNotEmpty() && keys.all { it.z == tileZoom })
        }
    }

    @Test
    fun aViewOfNoSizeNeedsNoTile() {
        assertEquals(emptyList<TileKey>(), tilesInView(ViewArea(twelve.center, 12.0, 0.0, 850.0)))
        assertEquals(emptyList<TileKey>(), tilesInView(ViewArea(twelve.center, 12.0, 400.0, 0.0)))
    }

    @Test
    fun acrossTheAntimeridianTheWorldRepeats() {
        val keys = tilesInView(ViewArea(LatLon(46.6863, 179.999), 12.0, widthPt, heightPt))
        val count = 1 shl 13
        assertTrue(keys.all { it.x in 0 until count })
        assertTrue(keys.any { it.x == 0 } && keys.any { it.x == count - 1 })
    }

    @Test
    fun noTileLiesBeyondTheLatitudeLimitAndAWideViewNeedsEachTileOnce() {
        val north = tilesInView(ViewArea(LatLon(MAX_LATITUDE, 7.8632), 5.0, widthPt, heightPt))
        assertTrue(north.all { it.y >= 0 })
        assertEquals(0, north.minOf { it.y })
        // At map zoom 5 the world is 16384 pt wide: a view of 40000 pt sees it more than twice.
        val wide = tilesInView(ViewArea(LatLon(0.0, 0.0), 5.0, 40_000.0, 40_000.0))
        assertEquals(64 * 64, wide.size)
        assertEquals(wide.size, wide.toSet().size)
    }

    // --- Drawing a frame ------------------------------------------------------------------------

    @Test
    fun eachTileIsDrawnAtItsSquareAndReportedFromTheWindowsTopLeft() {
        val colours = mapOf(
            *tilesInView(ViewArea(twelve.center, 12.0, widthPt, heightPt))
                .mapIndexed { i, key -> key to Color(0xFF000000 or (0x101010L * (i + 1))) }
                .toTypedArray()
        )
        val images = colours.mapValues { (_, c) -> MapTile.Image(solid(c), TileSource.MEMORY) }
        val painter = TilePainter()
        val frame = draw(painter, twelve, { images[it] ?: MapTile.Loading })
        assertEquals(12, frame.drawn.size)
        for (tile in frame.drawn) {
            assertEquals(256.0, tile.rightPt - tile.leftPt, 1e-6)
            assertEquals(256.0, tile.bottomPt - tile.topPt, 1e-6)
        }
        val first = frame.drawn.single { it.key == TileKey(13, 4200, 2900) }
        assertEquals(-156.0, first.leftPt, 1e-6)
        assertEquals(-10.0, first.topPt, 1e-6)
        for ((x, y) in listOf(10.0 to 10.0, 200.0 to 425.0, 390.0 to 840.0, 99.0 to 245.0, 101.0 to 247.0)) {
            val (key, _) = keyAt(twelve, x, y)
            assertEquals("$x, $y in $key", colours.getValue(key), pixel(frame, x, y))
        }
    }

    @Test
    fun withAnOriginTheTilesAreReportedFromTheWindowsTopLeft() {
        val painter = TilePainter()
        painter.originPx = androidx.compose.ui.geometry.Offset(0f, 48f)
        val image = MapTile.Image(solid(Color.Red), TileSource.MEMORY)
        val frame = draw(painter, twelve, { image })
        val first = frame.drawn.single { it.key == TileKey(13, 4200, 2900) }
        assertEquals(24.0 - 10.0, first.topPt, 1e-6)
    }

    @Test
    fun aMissingTileIsFogAlsoWhereATileOfALowerZoomIsHeld() {
        val (failedKey, failedAt) = keyAt(twelve, 200.0, 425.0)
        val parent = TileKey(12, failedKey.x / 2, failedKey.y / 2)
        val held = MapTile.Image(solid(Color.Red), TileSource.MEMORY)
        for (missing in listOf(MapTile.Failed, MapTile.NotPublished)) {
            val frame = draw(TilePainter(), twelve, { key ->
                if (key ==
                    failedKey
                ) {
                    missing
                } else if (key == parent) {
                    held
                } else {
                    MapTile.Loading
                }
            })
            assertEquals(Palette.Fog, pixel(frame, failedAt.first + 128, failedAt.second + 128))
            assertTrue(frame.drawn.none { it.key == failedKey })
        }
    }

    @Test
    fun aLoadingTileShowsItsParentEnlargedThenItsHeldChildren() {
        val (key, at) = keyAt(twelve, 200.0, 425.0)
        val grand = TileKey(11, key.x shr 2, key.y shr 2)
        // The grandparent's quarter-of-a-quarter that covers [key]: its own colour there.
        val grandImage = Bitmap.createBitmap(256, 256, Bitmap.Config.ARGB_8888).apply { eraseColor(Color.Blue.toArgb()) }
        val qx = (key.x - (grand.x shl 2)) * 64
        val qy = (key.y - (grand.y shl 2)) * 64
        for (x in qx until qx + 64) for (y in qy until qy + 64) grandImage.setPixel(x, y, Color.Green.toArgb())
        val child = TileKey(14, key.x * 2 + 1, key.y * 2)
        val tiles = mapOf(
            grand to MapTile.Image(grandImage, TileSource.MEMORY),
            child to MapTile.Image(solid(Color.Red), TileSource.MEMORY)
        )
        val frame = draw(TilePainter(), twelve, { tiles[it] ?: MapTile.Loading })
        // The grandparent's part fills the tile; the held child covers its top right quarter.
        assertEquals(Color.Green, pixel(frame, at.first + 64, at.second + 64))
        assertEquals(Color.Green, pixel(frame, at.first + 64, at.second + 192))
        assertEquals(Color.Red, pixel(frame, at.first + 192, at.second + 64))
        val reported = frame.drawn.single { it.key == grand }
        assertEquals(1024.0, reported.rightPt - reported.leftPt, 1e-6)
        assertEquals(at.first - (key.x - (grand.x shl 2)) * 256.0, reported.leftPt, 1e-6)
        val small = frame.drawn.single { it.key == child }
        assertEquals(128.0, small.rightPt - small.leftPt, 1e-6)
        assertEquals(at.first + 128, small.leftPt, 1e-6)
    }

    @Test
    fun withNothingHeldTheFrameIsFog() {
        val frame = draw(TilePainter(), twelve, { MapTile.Loading })
        assertEquals(emptyList<DrawnTile>(), frame.drawn)
        for ((x, y) in listOf(0.0 to 0.0, 200.0 to 425.0, 399.0 to 849.0)) assertEquals(Palette.Fog, pixel(frame, x, y))
    }

    /** BUDGET-3's frames: how long the JVM takes to draw a frame of 12 tiles, printed for the package's report. */
    @Test
    fun aFrameOf12Tiles() {
        val keys = tilesInView(ViewArea(twelve.center, 12.0, widthPt, heightPt))
        val images = keys.associateWith { MapTile.Image(solid(Color(0xFF336699)), TileSource.MEMORY) }
        val painter = TilePainter()
        val target = Bitmap.createBitmap((widthPt * density).toInt(), (heightPt * density).toInt(), Bitmap.Config.ARGB_8888)
        repeat(WARM_UP) { draw(painter, twelve, { images[it] ?: MapTile.Loading }, target) }
        val frames = 200
        val start = System.nanoTime()
        var drawn = 0
        repeat(frames) { drawn += draw(painter, twelve, { images[it] ?: MapTile.Loading }, target).drawn.size }
        val ms = (System.nanoTime() - start) / 1e6 / frames
        assertEquals(12 * frames, drawn)
        println("TileLayer: a frame of 12 map tiles takes %.2f ms on the JVM (Robolectric, native graphics, 800 × 1700 px)".format(ms))
    }

    private companion object {
        const val WARM_UP = 50
    }
}
