package sunshine.app.ui.map

import android.graphics.Color
import androidx.compose.ui.graphics.toArgb
import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.GraphicsMode
import sunshine.app.ui.look.Hatching
import sunshine.app.ui.look.Palette
import sunshine.core.CELL_SHADE
import sunshine.core.CELL_SUN
import sunshine.core.CELL_UNKNOWN
import sunshine.core.Camera
import sunshine.core.CellStates
import sunshine.core.LatLon
import sunshine.core.OverlayGrid
import sunshine.core.ViewArea
import sunshine.core.overlayGrid
import sunshine.core.toWorld

/**
 * The overlay's image and place (OVL-5, LOOK-3, design D4.11): one pixel a pt of the lattice, sun
 * clear, shade Shade, unknown Hatch on Fog fixed to the world; placed at its cells in the world at
 * any camera, scaled with the zoom.
 */
@RunWith(RobolectricTestRunner::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
class OverlayLayerTest {
    private val area = ViewArea(LatLon(46.6863, 7.8632), 14.0, 40.0, 40.0)

    private fun cells(grid: OverlayGrid, code: (Int) -> Int): CellStates = CellStates(
        grid,
        CellStates.pack(
            ByteArray(grid.cellCount) {
                code(it).toByte()
            }
        )
    )

    @Test
    fun eachCellIsASquareOfCellPtPixelsInItsStatesColour() {
        val grid = overlayGrid(area, 4)
        val states = cells(grid) { i -> i % 3 }
        val image = overlayImage(states)!!
        assertEquals(grid.columns * 4, image.width)
        assertEquals(grid.rows * 4, image.height)
        for (row in 0 until grid.rows) {
            for (column in 0 until grid.columns) {
                val code = states.code(grid.index(column, row))
                for (y in row * 4 until row * 4 + 4) {
                    for (x in column * 4 until column * 4 + 4) {
                        val p = image.getPixel(x, y)
                        when (code) {
                            CELL_SUN -> assertEquals("sun is clear", 0, Color.alpha(p))

                            CELL_SHADE -> assertEquals(Palette.Shade.toArgb(), p)

                            CELL_UNKNOWN -> {
                                val stripe = Hatching.stripeAt(grid.westPt(0) + x + 0.5, grid.northPt(0) + y + 0.5)
                                assertEquals(if (stripe) Palette.Hatch.toArgb() else Palette.Fog.toArgb(), p)
                            }
                        }
                    }
                }
            }
        }
    }

    @Test
    fun theHatchingRunsOnAcrossTwoOverlaysOfTheSameLattice() {
        val a = overlayGrid(area, 2)
        val b = overlayGrid(area.copy(center = LatLon(46.6863, 7.8634)), 2)
        val imageA = overlayImage(cells(a) { CELL_UNKNOWN })!!
        val imageB = overlayImage(cells(b) { CELL_UNKNOWN })!!
        val dx = ((b.firstColumn - a.firstColumn) * 2).toInt()
        assertTrue("the views overlap", dx in 1 until imageA.width)
        for (y in 0 until minOf(imageA.height, imageB.height)) {
            for (x in dx until imageA.width) assertEquals("($x, $y)", imageA.getPixel(x, y), imageB.getPixel(x - dx, y))
        }
    }

    @Test
    fun aGridWithoutCellsHasNoImage() {
        val grid = OverlayGrid(area, 2, 0, 0, 0, 0)
        assertNull(overlayImage(CellStates(grid, ByteArray(0))))
        assertNull(overlayBounds(grid, Camera(area.center, area.zoom), 40.0, 40.0))
    }

    @Test
    fun theImageLiesAtItsCellsInTheWorldAndScalesWithTheZoom() {
        val grid = overlayGrid(area, 2)
        val c = toWorld(area.center, area.zoom)
        val atRest = overlayBounds(grid, Camera(area.center, area.zoom), 40.0, 40.0)!!
        assertArrayEquals(
            doubleArrayOf(
                grid.westPt(0) - (c[0] - 20),
                grid.northPt(0) - (c[1] - 20),
                grid.westPt(grid.columns) - (c[0] - 20),
                grid.northPt(grid.rows) - (c[1] - 20)
            ),
            atRest,
            1e-6
        )
        assertTrue("it covers the view", atRest[0] <= 0 && atRest[1] <= 0 && atRest[2] >= 40 && atRest[3] >= 40)
        // A zoom out by 1 level around the same centre: half as large, around the same point.
        val out = overlayBounds(grid, Camera(area.center, area.zoom - 1), 40.0, 40.0)!!
        assertEquals((atRest[2] - atRest[0]) / 2, out[2] - out[0], 1e-6)
        assertEquals(20.0 + (atRest[0] - 20) / 2, out[0], 1e-6)
        // A pan: it moves with the map.
        val east = toWorld(area.center, area.zoom).let { sunshine.core.fromWorld(it[0] + 10, it[1], area.zoom) }
        val panned = overlayBounds(grid, Camera(east, area.zoom), 40.0, 40.0)!!
        assertEquals(atRest[0] - 10, panned[0], 1e-6)
    }
}
