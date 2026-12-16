package sunshine.app.ui.map

import android.graphics.Bitmap
import android.graphics.Paint
import android.graphics.Rect
import androidx.compose.foundation.Canvas
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.drawIntoCanvas
import androidx.compose.ui.graphics.nativeCanvas
import androidx.compose.ui.graphics.toArgb
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import kotlin.math.pow
import kotlin.math.roundToInt
import sunshine.app.AppGraph
import sunshine.app.testhook.TestIds
import sunshine.app.ui.look.Hatching
import sunshine.app.ui.look.Palette
import sunshine.core.CELL_SHADE
import sunshine.core.CELL_UNKNOWN
import sunshine.core.Camera
import sunshine.core.CellStates
import sunshine.core.OverlayGrid
import sunshine.core.toWorld
import sunshine.core.worldSizePt

/**
 * The `Sun & shade` overlay on the map (OVL-3, OVL-5, LOOK-3; design D4.11, risk R9): the overlay
 * that `OverlayEngine.shown` gives, drawn between the map tiles and the position dot.
 *
 * - **One image a step**: one pixel a pt of the lattice ([overlayImage]), made once for each step's
 *   cells; a draw is one bitmap, no call per cell.
 * - **Crisp cells**: scaled to the screen by nearest neighbour, its edges on whole pixels.
 * - **Colours**: shade Shade, sun clear, unknown the hatching of LOOK-3 (Hatch on Fog), the whole
 *   image at the stored `Overlay opacity`; a change of the opacity draws again and computes nothing.
 * - **Fixed to the terrain**: the image lies at its cells' place in the world at the camera of each
 *   frame, so that an overlay of an earlier view moves and scales with the map (OVL-6); the hatching
 *   is laid out in world pt of the lattice, so that it runs on across cells and steps.
 *
 * The camera and the opacity are read in the draw phase: a move draws again without recomposing.
 */
@Composable
fun OverlayLayer(graph: AppGraph, modifier: Modifier = Modifier) {
    val shown = graph.overlay.shown.value
    val cells = shown?.cells
    val image = remember(cells) { cells?.let(::overlayImage) }
    val painter = remember { OverlayPainter() }
    Canvas(
        modifier
            .testTag(TestIds.OVERLAY_LAYER)
            .semantics { contentDescription = "Sun and shade" }
    ) {
        if (cells == null || image == null) return@Canvas
        painter.draw(this, image, cells.grid, graph.camera.camera.value, graph.settings.values.value.overlayOpacityPercent)
    }
}

/**
 * The image of an overlay's cells: one pixel a pt of the lattice, the cell of column c and row r at
 * (c · cellPt, r · cellPt); sun transparent, shade Shade, unknown Hatch or Fog by [Hatching.stripeAt]
 * at the pixel's centre in world pt of the lattice's zoom. Opaque colours: the opacity is the
 * draw's. Null for a grid without cells.
 */
fun overlayImage(cells: CellStates): Bitmap? {
    val grid = cells.grid
    val cell = grid.cellPt
    val width = grid.columns * cell
    val height = grid.rows * cell
    if (width <= 0 || height <= 0) return null
    val pixels = IntArray(width * height)
    val shade = Palette.Shade.toArgb()
    val hatch = Palette.Hatch.toArgb()
    val fog = Palette.Fog.toArgb()
    val west = grid.westPt(0)
    val north = grid.northPt(0)
    for (row in 0 until grid.rows) {
        for (column in 0 until grid.columns) {
            val code = cells.code(grid.index(column, row))
            if (code != CELL_SHADE && code != CELL_UNKNOWN) continue
            for (y in row * cell until (row + 1) * cell) {
                val line = y * width
                for (x in column * cell until (column + 1) * cell) {
                    pixels[line + x] = when (code) {
                        CELL_SHADE -> shade
                        else -> if (Hatching.stripeAt(west + x + 0.5, north + y + 0.5)) hatch else fog
                    }
                }
            }
        }
    }
    return Bitmap.createBitmap(pixels, width, height, Bitmap.Config.ARGB_8888)
}

/** Draws an overlay's image at a camera; holds what it reuses between frames. */
internal class OverlayPainter {
    // Nearest neighbour and no antialiasing: the cells' edges stay crisp (OVL-5), the hatching hard (LOOK-3).
    private val paint = Paint().apply {
        isFilterBitmap = false
        isAntiAlias = false
        isDither = false
    }
    private val dst = Rect()

    /** Draws [image] of the cells of [grid] at [camera], at [opacityPercent]. */
    fun draw(scope: DrawScope, image: Bitmap, grid: OverlayGrid, camera: Camera, opacityPercent: Int) = with(scope) {
        val d = density.toDouble()
        val placed = overlayBounds(grid, camera, size.width / d, size.height / d) ?: return@with
        dst.set(
            (placed[0] * d).roundToInt(),
            (placed[1] * d).roundToInt(),
            (placed[2] * d).roundToInt(),
            (placed[3] * d).roundToInt()
        )
        if (dst.isEmpty) return@with
        paint.alpha = (opacityPercent.coerceIn(0, 100) * 255 + 50) / 100
        drawIntoCanvas { it.nativeCanvas.drawBitmap(image, null, dst, paint) }
    }
}

/**
 * Where the cells of [grid] lie on a view of [widthPt] × [heightPt] at [camera]: left, top, right and
 * bottom in pt from the view's top left; the world's copy nearest to the view (it repeats east and
 * west). Null where the grid has no cells.
 */
fun overlayBounds(grid: OverlayGrid, camera: Camera, widthPt: Double, heightPt: Double): DoubleArray? {
    if (grid.columns == 0 || grid.rows == 0) return null
    val scale = 2.0.pow(camera.zoom - grid.zoom)
    val centre = toWorld(camera.center, camera.zoom)
    val width = grid.columns * grid.cellPt * scale
    var left = grid.westPt(0) * scale - (centre[0] - widthPt / 2)
    // The copy of the world whose cells lie nearest to the view's centre.
    val world = worldSizePt(camera.zoom)
    left -= Math.round((left + width / 2 - widthPt / 2) / world) * world
    val top = grid.northPt(0) * scale - (centre[1] - heightPt / 2)
    return doubleArrayOf(left, top, left + width, top + grid.rows * grid.cellPt * scale)
}
